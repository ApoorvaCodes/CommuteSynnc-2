"""Identity business logic. Tenant resolution from email domain, registration with
verification email, login, refresh rotation, profile + saved-locations + vehicle CRUD."""

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Iterable

from fastapi import HTTPException, status
from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity import schemas
from app.modules.identity.email import send_verification_email
from app.modules.identity.jwt import (
    find_active_refresh_token,
    issue_refresh_token,
    revoke_chain_from,
    revoke_user_device,
)
from app.modules.identity.models import (
    Device,
    EmailVerification,
    SavedLocation,
    Tenant,
    User,
    Vehicle,
)
from app.security import hash_password, issue_access_token, verify_password
from app.settings import settings
from app.tenant_ctx import set_tenant_id

VERIFICATION_TTL_HOURS = 24


# ---------- helpers ----------

def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


def _domain_of(email: str) -> str:
    return email.split("@", 1)[1].lower()


def _user_to_out(u: User) -> schemas.UserOut:
    return schemas.UserOut.model_validate(u)


def _saved_to_out(s: SavedLocation) -> schemas.SavedLocationOut:
    pt = to_shape(s.point) if s.point is not None else None
    loc = schemas.LatLng(
        latitude=pt.y if pt else 0.0,
        longitude=pt.x if pt else 0.0,
        address=s.address,
        short_name=s.short_name,
    )
    return schemas.SavedLocationOut(
        id=s.id,
        user_id=s.user_id,
        label=s.label,  # type: ignore[arg-type]
        name=s.name,
        location=loc,
        created_at=s.created_at,
    )


async def _resolve_or_create_tenant(db: AsyncSession, email: str) -> Tenant:
    domain = _domain_of(email)
    t = (await db.execute(select(Tenant).where(Tenant.domain == domain))).scalar_one_or_none()
    if t is not None:
        return t
    # First user from a new domain bootstraps the tenant. Restrict in production via
    # an allowlist; for the demo this matches the plan's "tenant-per-domain" stance.
    t = Tenant(domain=domain, name=domain.split(".")[0].title(), created_at=_now())
    db.add(t)
    await db.flush()
    return t


async def _ensure_device(
    db: AsyncSession,
    *,
    user: User,
    fingerprint: str | None,
    platform: str | None,
) -> None:
    if not fingerprint or not platform:
        return
    existing = (
        await db.execute(
            select(Device).where(
                Device.user_id == user.id, Device.device_fingerprint == fingerprint
            )
        )
    ).scalar_one_or_none()
    if existing is None:
        db.add(
            Device(
                user_id=user.id,
                tenant_id=user.tenant_id,
                device_fingerprint=fingerprint,
                platform=platform,
                last_seen_at=_now(),
                created_at=_now(),
            )
        )
    else:
        existing.last_seen_at = _now()


async def _send_verification(db: AsyncSession, user: User) -> None:
    raw = secrets.token_urlsafe(32)
    digest = hashlib.sha256(raw.encode()).hexdigest()
    db.add(
        EmailVerification(
            user_id=user.id,
            tenant_id=user.tenant_id,
            token_sha256=digest,
            expires_at=_now() + timedelta(hours=VERIFICATION_TTL_HOURS),
            created_at=_now(),
        )
    )
    link = f"{settings.public_app_url}/auth/verify?token={raw}"
    try:
        await send_verification_email(to_email=user.email, name=user.name, link=link)
    except Exception:
        # Verification record is still persisted; user can request resend.
        pass


# ---------- public service surface ----------

async def register_user(
    db: AsyncSession, body: schemas.RegisterRequest
) -> schemas.RegisterResponse:
    tenant = await _resolve_or_create_tenant(db, body.email)
    # Tenant must be set before insert so RLS policy WITH CHECK passes.
    set_tenant_id(tenant.id)

    existing = (
        await db.execute(
            select(User).where(User.tenant_id == tenant.id, User.email == body.email)
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(409, detail={"code": "email_taken", "message": "Email already registered"})

    user = User(
        tenant_id=tenant.id,
        email=str(body.email),
        password_hash=hash_password(body.password),
        name=body.name,
        department=body.department,
        phone=body.phone,
        contact_email=str(body.email),
        profile_complete=False,
        trust_level=0,
        created_at=_now(),
    )
    db.add(user)
    await db.flush()
    await _ensure_device(
        db, user=user, fingerprint=body.device_fingerprint, platform=body.device_platform
    )
    await _send_verification(db, user)
    await db.commit()

    return schemas.RegisterResponse(verification_sent=True, user=_user_to_out(user))


async def verify_email(db: AsyncSession, token: str) -> str:
    digest = hashlib.sha256(token.encode()).hexdigest()
    ev = (
        await db.execute(
            select(EmailVerification).where(EmailVerification.token_sha256 == digest)
        )
    ).scalar_one_or_none()
    if ev is None or ev.consumed_at is not None or ev.expires_at <= _now():
        raise HTTPException(400, detail={"code": "verification_invalid"})

    set_tenant_id(ev.tenant_id)
    user = await db.get(User, ev.user_id)
    if user is None:
        raise HTTPException(400, detail={"code": "verification_invalid"})

    ev.consumed_at = _now()
    user.is_email_verified = True
    user.trust_level = max(user.trust_level, 1)
    await db.commit()

    # Expo Router: (auth) is a route group invisible in URLs, so a top-level
    # `commutesync://login?verified=1` lands on app/(auth)/login.tsx directly.
    return f"commutesync://login?verified=1&email={user.email}"


async def resend_verification(db: AsyncSession, email: str) -> dict:
    domain = _domain_of(email)
    tenant = (await db.execute(select(Tenant).where(Tenant.domain == domain))).scalar_one_or_none()
    if tenant is None:
        return {"ok": True}  # don't leak account existence
    set_tenant_id(tenant.id)
    user = (
        await db.execute(select(User).where(User.tenant_id == tenant.id, User.email == email))
    ).scalar_one_or_none()
    if user is None or user.is_email_verified:
        return {"ok": True}
    await _send_verification(db, user)
    await db.commit()
    return {"ok": True}


async def login(db: AsyncSession, body: schemas.LoginRequest) -> schemas.LoginResponse:
    domain = _domain_of(body.email)
    tenant = (await db.execute(select(Tenant).where(Tenant.domain == domain))).scalar_one_or_none()
    if tenant is None:
        raise HTTPException(401, detail={"code": "invalid_credentials"})

    set_tenant_id(tenant.id)
    user = (
        await db.execute(select(User).where(User.tenant_id == tenant.id, User.email == body.email))
    ).scalar_one_or_none()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, detail={"code": "invalid_credentials"})
    if user.is_suspended_until is not None and user.is_suspended_until > _now():
        raise HTTPException(
            403,
            detail={
                "code": "user_suspended",
                "message": "Account suspended pending review.",
            },
        )

    await _ensure_device(
        db, user=user, fingerprint=body.device_fingerprint, platform=body.device_platform
    )
    access, exp_ms = issue_access_token(
        user_id=user.id, tenant_id=user.tenant_id, device_id=body.device_fingerprint
    )
    refresh = await issue_refresh_token(
        db, user_id=user.id, tenant_id=user.tenant_id, device_id=body.device_fingerprint
    )
    await db.commit()

    return schemas.LoginResponse(
        user=_user_to_out(user),
        tokens=schemas.TokenPair(access_token=access, refresh_token=refresh, expires_at=exp_ms),
    )


async def refresh_tokens(db: AsyncSession, body: schemas.RefreshRequest) -> schemas.LoginResponse:
    rt = await find_active_refresh_token(
        db, raw_token=body.refresh_token, device_id=body.device_fingerprint
    )
    if rt is None:
        # If a used or revoked token is replayed, revoke the chain (compromise response).
        # We can't find the chain head from a replayed token, so just 401 here.
        raise HTTPException(401, detail={"code": "invalid_refresh"})

    set_tenant_id(rt.tenant_id)
    user = await db.get(User, rt.user_id)
    if user is None:
        raise HTTPException(401, detail={"code": "invalid_refresh"})

    rt.used_at = _now()
    new_raw = await issue_refresh_token(
        db,
        user_id=user.id,
        tenant_id=user.tenant_id,
        device_id=body.device_fingerprint,
        replaces=rt.id,
    )
    access, exp_ms = issue_access_token(
        user_id=user.id, tenant_id=user.tenant_id, device_id=body.device_fingerprint
    )
    await db.commit()

    return schemas.LoginResponse(
        user=_user_to_out(user),
        tokens=schemas.TokenPair(access_token=access, refresh_token=new_raw, expires_at=exp_ms),
    )


async def logout(db: AsyncSession, user_id: str, device_id: str) -> None:
    set_tenant_id_from_user_id = await db.get(User, uuid.UUID(user_id))
    if set_tenant_id_from_user_id is not None:
        set_tenant_id(set_tenant_id_from_user_id.tenant_id)
    await revoke_user_device(db, user_id=uuid.UUID(user_id), device_id=device_id)
    await db.commit()


# ---------- profile + vehicle + saved locations ----------

async def get_me(db: AsyncSession, user_id: str) -> schemas.UserOut:
    u = await db.get(User, uuid.UUID(user_id))
    if u is None:
        raise HTTPException(404, detail={"code": "not_found"})
    return _user_to_out(u)


async def update_me(
    db: AsyncSession, user_id: str, patch: schemas.UserPatch
) -> schemas.UserOut:
    u = await db.get(User, uuid.UUID(user_id))
    if u is None:
        raise HTTPException(404, detail={"code": "not_found"})
    data = patch.model_dump(exclude_unset=True, by_alias=False)
    for k, v in data.items():
        setattr(u, k, v)
    # Mark profile complete if the required v2 fields are present.
    if u.phone and u.contact_email and u.department:
        u.profile_complete = True
        u.trust_level = max(u.trust_level, 2)
    await db.commit()
    return _user_to_out(u)


async def get_vehicle(db: AsyncSession, user_id: str) -> schemas.VehicleOut | None:
    v = (
        await db.execute(select(Vehicle).where(Vehicle.user_id == uuid.UUID(user_id)))
    ).scalar_one_or_none()
    if v is None:
        return None
    return schemas.VehicleOut.model_validate(v)


async def upsert_vehicle(
    db: AsyncSession, user_id: str, body: schemas.VehicleIn
) -> schemas.VehicleOut:
    uid = uuid.UUID(user_id)
    user = await db.get(User, uid)
    if user is None:
        raise HTTPException(404, detail={"code": "not_found"})
    v = (await db.execute(select(Vehicle).where(Vehicle.user_id == uid))).scalar_one_or_none()
    now = _now()
    if v is None:
        v = Vehicle(
            user_id=uid,
            tenant_id=user.tenant_id,
            fuel_type=body.fuel_type,
            seats=body.seats,
            make=body.make,
            model=body.model,
            registration_plate=body.registration_plate,
            created_at=now,
            updated_at=now,
        )
        db.add(v)
    else:
        v.fuel_type = body.fuel_type
        v.seats = body.seats
        v.make = body.make
        v.model = body.model
        v.registration_plate = body.registration_plate
        v.updated_at = now
    await db.commit()
    return schemas.VehicleOut.model_validate(v)


async def list_saved_locations(db: AsyncSession, user_id: str) -> list[schemas.SavedLocationOut]:
    rows: Iterable[SavedLocation] = (
        await db.execute(
            select(SavedLocation).where(SavedLocation.user_id == uuid.UUID(user_id))
        )
    ).scalars().all()
    return [_saved_to_out(s) for s in rows]


async def create_saved_location(
    db: AsyncSession, user_id: str, body: schemas.SavedLocationIn
) -> schemas.SavedLocationOut:
    uid = uuid.UUID(user_id)
    user = await db.get(User, uid)
    if user is None:
        raise HTTPException(404, detail={"code": "not_found"})
    s = SavedLocation(
        user_id=uid,
        tenant_id=user.tenant_id,
        label=body.label,
        name=body.name,
        point=from_shape(Point(body.location.longitude, body.location.latitude), srid=4326),
        address=body.location.address,
        short_name=body.location.short_name,
        created_at=_now(),
    )
    db.add(s)
    await db.commit()
    return _saved_to_out(s)


async def update_saved_location(
    db: AsyncSession, user_id: str, loc_id: uuid.UUID, patch: schemas.SavedLocationPatch
) -> schemas.SavedLocationOut:
    s = await db.get(SavedLocation, loc_id)
    if s is None or str(s.user_id) != user_id:
        raise HTTPException(404, detail={"code": "not_found"})
    if patch.label is not None:
        s.label = patch.label
    if patch.name is not None:
        s.name = patch.name
    if patch.location is not None:
        s.point = from_shape(
            Point(patch.location.longitude, patch.location.latitude), srid=4326
        )
        s.address = patch.location.address
        s.short_name = patch.location.short_name
    await db.commit()
    return _saved_to_out(s)


async def delete_saved_location(
    db: AsyncSession, user_id: str, loc_id: uuid.UUID
) -> None:
    s = await db.get(SavedLocation, loc_id)
    if s is None or str(s.user_id) != user_id:
        raise HTTPException(404, detail={"code": "not_found"})
    await db.delete(s)
    await db.commit()
