"""Refresh-token helpers. Access tokens live in app.security; refresh tokens are
opaque random strings stored hashed and rotated single-use, with device binding
enforced per CommuteSync.md §14."""

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.identity.models import RefreshToken
from app.settings import settings


def _sha256(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


async def issue_refresh_token(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    tenant_id: uuid.UUID,
    device_id: str,
    replaces: uuid.UUID | None = None,
) -> str:
    raw = secrets.token_urlsafe(48)
    now = datetime.now(tz=timezone.utc)
    expires = now + timedelta(days=settings.refresh_token_ttl_days)
    rt = RefreshToken(
        user_id=user_id,
        tenant_id=tenant_id,
        device_id=device_id,
        token_hash=_sha256(raw),
        issued_at=now,
        expires_at=expires,
    )
    if replaces is not None:
        rt.replaced_by = None  # the predecessor records us, not the other way around
    db.add(rt)
    await db.flush()
    if replaces is not None:
        prev = await db.get(RefreshToken, replaces)
        if prev is not None:
            prev.replaced_by = rt.id
    return raw


async def find_active_refresh_token(
    db: AsyncSession, *, raw_token: str, device_id: str
) -> RefreshToken | None:
    h = _sha256(raw_token)
    rt = (await db.execute(select(RefreshToken).where(RefreshToken.token_hash == h))).scalar_one_or_none()
    if rt is None:
        return None
    if rt.device_id != device_id:
        return None
    if rt.revoked_at is not None or rt.used_at is not None:
        return None
    if rt.expires_at <= datetime.now(tz=timezone.utc):
        return None
    return rt


async def revoke_chain_from(db: AsyncSession, *, head_id: uuid.UUID) -> None:
    """Walk the replaced_by chain from head_id and revoke every node (compromise
    response when a used token is replayed)."""
    now = datetime.now(tz=timezone.utc)
    cur_id: uuid.UUID | None = head_id
    while cur_id is not None:
        rt = await db.get(RefreshToken, cur_id)
        if rt is None:
            break
        rt.revoked_at = now
        cur_id = rt.replaced_by


async def revoke_user_device(
    db: AsyncSession, *, user_id: uuid.UUID, device_id: str
) -> None:
    rows = (
        await db.execute(
            select(RefreshToken).where(
                RefreshToken.user_id == user_id,
                RefreshToken.device_id == device_id,
                RefreshToken.revoked_at.is_(None),
            )
        )
    ).scalars().all()
    now = datetime.now(tz=timezone.utc)
    for rt in rows:
        rt.revoked_at = now
