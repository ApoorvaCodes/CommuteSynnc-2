"""Rides business logic: schedule CRUD, instant-booking, ride lifecycle, ratings.

§8.2 vehicle gate (412 vehicle_required) is enforced on schedule create when role==DRIVER.
§8.3 confirm_match uses optimistic concurrency with `serverState` 409 envelope.
§8.4 CO2 is computed on ride complete and persisted alongside actual_fare.
§8.5 matching is delegated to matching.py / matching_utils.py.
"""

import base64
import json
import uuid
from datetime import datetime, time as dtime, timedelta, timezone

from fastapi import HTTPException
from geoalchemy2.shape import from_shape, to_shape
from shapely.geometry import Point
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.policies import (
    INSTANT_BOOKING_EXPIRY_MINUTES,
    MAX_ACTIVE_SCHEDULES,
)
from app.modules.identity.models import User, Vehicle
from app.modules.identity.schemas import LatLng
from app.modules.rides import schemas
from app.modules.rides.co2 import co2_saved_g_per_person
from app.modules.rides.matching_utils import DOW_INT_TO_NAME, DOW_NAME_TO_INT
from app.modules.rides.models import (
    InstantBooking,
    Match,
    Rating,
    Ride,
    Schedule,
)
from app.outbox import write_outbox


# ---------- helpers ----------

def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


def _parse_hhmm(s: str) -> dtime:
    h, m = s.split(":")
    return dtime(int(h), int(m))


def _fmt_hhmm(t: dtime) -> str:
    return f"{t.hour:02d}:{t.minute:02d}"


def _short_name_from_address(address: str) -> str:
    """Derive a compact display name from a full address string."""
    if not address:
        return ""
    # Use the first comma-separated segment as a short name
    return address.split(",")[0].strip()


def _latlng_from_geog(g, address: str, short_name: str) -> LatLng:
    p = to_shape(g) if g is not None else None
    return LatLng(
        latitude=p.y if p else 0.0,
        longitude=p.x if p else 0.0,
        address=address,
        short_name=short_name or _short_name_from_address(address),
    )


def _schedule_to_out(s: Schedule) -> schemas.ScheduleOut:
    return schemas.ScheduleOut(
        id=s.id,
        tenant_id=s.tenant_id,
        user_id=s.user_id,
        role=s.role,  # type: ignore[arg-type]
        origin=_latlng_from_geog(s.origin, s.origin_address, s.origin_address),
        destination=_latlng_from_geog(s.destination, s.destination_address, s.destination_address),
        departure_time=_fmt_hhmm(s.departure_time),
        days_of_week=[DOW_INT_TO_NAME[d] for d in s.days_of_week],  # type: ignore[arg-type,misc]
        preferences=s.preferences,
        is_active=s.is_active,
        version=s.version,
        created_at=s.created_at,
        updated_at=s.updated_at,
    )


def _ride_to_out(r: Ride) -> schemas.RideOut:
    return schemas.RideOut.model_validate(r)


def _instant_to_out(b: InstantBooking) -> schemas.InstantBookingOut:
    return schemas.InstantBookingOut(
        id=b.id,
        tenant_id=b.tenant_id,
        user_id=b.user_id,
        origin=_latlng_from_geog(b.origin, b.origin_address, ""),
        destination=_latlng_from_geog(b.destination, b.destination_address, ""),
        status=b.status,  # type: ignore[arg-type]
        version=b.version,
        expires_at=b.expires_at,
        matched_ride_id=b.matched_ride_id,
        created_at=b.created_at,
    )


# ---------- Schedules ----------

async def list_schedules(db: AsyncSession, user_id: str) -> list[schemas.ScheduleOut]:
    rows = (
        await db.execute(
            select(Schedule).where(
                Schedule.user_id == uuid.UUID(user_id),
                Schedule.deleted_at.is_(None),
            )
        )
    ).scalars().all()
    return [_schedule_to_out(s) for s in rows]


async def count_active_schedules(db: AsyncSession, user_id: uuid.UUID) -> int:
    res = await db.execute(
        select(Schedule).where(
            Schedule.user_id == user_id,
            Schedule.is_active.is_(True),
            Schedule.deleted_at.is_(None),
        )
    )
    return len(res.scalars().all())


async def create_schedule(
    db: AsyncSession, user_id: str, body: schemas.ScheduleIn
) -> schemas.ScheduleOut:
    uid = uuid.UUID(user_id)
    user = await db.get(User, uid)
    if user is None:
        raise HTTPException(404, detail={"code": "not_found"})

    # §8.2 vehicle gate (ADR-14): driver schedule requires a registered vehicle.
    if body.role == "DRIVER":
        veh = (
            await db.execute(select(Vehicle).where(Vehicle.user_id == uid))
        ).scalar_one_or_none()
        if veh is None:
            raise HTTPException(
                status_code=412,
                detail={
                    "code": "vehicle_required",
                    "message": "Register a vehicle before creating a Driver schedule.",
                },
            )

    if await count_active_schedules(db, uid) >= MAX_ACTIVE_SCHEDULES:
        raise HTTPException(
            409,
            detail={
                "code": "max_schedules",
                "message": f"Maximum {MAX_ACTIVE_SCHEDULES} active schedules.",
            },
        )

    s = Schedule(
        tenant_id=user.tenant_id,
        user_id=uid,
        role=body.role,
        origin=from_shape(Point(body.origin.longitude, body.origin.latitude), srid=4326),
        origin_address=body.origin.address,
        destination=from_shape(
            Point(body.destination.longitude, body.destination.latitude), srid=4326
        ),
        destination_address=body.destination.address,
        departure_time=_parse_hhmm(body.departure_time),
        days_of_week=[DOW_NAME_TO_INT[d] for d in body.days_of_week],
        preferences=body.preferences,
        is_active=True,
        version=1,
        created_at=_now(),
        updated_at=_now(),
    )
    db.add(s)
    await db.flush()
    await write_outbox(
        db, "Schedule.Created", tenant_id=s.tenant_id, schedule_id=str(s.id), user_id=str(uid)
    )
    await db.commit()
    return _schedule_to_out(s)


async def update_schedule(
    db: AsyncSession, user_id: str, schedule_id: uuid.UUID, patch: schemas.SchedulePatch
) -> schemas.ScheduleOut:
    s = await db.get(Schedule, schedule_id)
    if s is None or str(s.user_id) != user_id or s.deleted_at is not None:
        raise HTTPException(404, detail={"code": "not_found"})
    if s.version != patch.version:
        raise HTTPException(
            409,
            detail={
                "code": "version_mismatch",
                "serverState": _schedule_to_out(s).model_dump(by_alias=True, mode="json"),
            },
        )

    if patch.role is not None:
        s.role = patch.role
    if patch.origin is not None:
        s.origin = from_shape(
            Point(patch.origin.longitude, patch.origin.latitude), srid=4326
        )
        s.origin_address = patch.origin.address
    if patch.destination is not None:
        s.destination = from_shape(
            Point(patch.destination.longitude, patch.destination.latitude), srid=4326
        )
        s.destination_address = patch.destination.address
    if patch.departure_time is not None:
        s.departure_time = _parse_hhmm(patch.departure_time)
    if patch.days_of_week is not None:
        s.days_of_week = [DOW_NAME_TO_INT[d] for d in patch.days_of_week]
    if patch.preferences is not None:
        s.preferences = patch.preferences
    if patch.is_active is not None:
        s.is_active = patch.is_active

    s.version += 1
    s.updated_at = _now()
    await write_outbox(
        db, "Schedule.Updated", tenant_id=s.tenant_id, schedule_id=str(s.id)
    )
    await db.commit()
    return _schedule_to_out(s)


async def delete_schedule(
    db: AsyncSession, user_id: str, schedule_id: uuid.UUID
) -> None:
    s = await db.get(Schedule, schedule_id)
    if s is None or str(s.user_id) != user_id or s.deleted_at is not None:
        raise HTTPException(404, detail={"code": "not_found"})
    s.deleted_at = _now()
    s.is_active = False
    s.version += 1
    s.updated_at = _now()
    await db.commit()


# ---------- Matches ----------

def _match_participant_for(
    *, user: User, schedule: Schedule, reveal_contact: bool
) -> schemas.MatchParticipant:
    contact = (
        schemas.ContactDetails(phone=user.phone, email=user.contact_email or user.email)
        if reveal_contact
        else None
    )
    return schemas.MatchParticipant(
        user_id=user.id,
        name=user.name,
        department=user.department,
        role=schedule.role,  # type: ignore[arg-type]
        origin=_latlng_from_geog(schedule.origin, schedule.origin_address, ""),
        destination=_latlng_from_geog(schedule.destination, schedule.destination_address, ""),
        contact_details=contact,
        departure_time=schedule.departure_time.strftime("%H:%M"),
        days_of_week=[DOW_INT_TO_NAME[d] for d in schedule.days_of_week],
    )


async def _match_to_out(db: AsyncSession, m: Match, *, reveal_contact: bool) -> schemas.MatchOut:
    a_sched = await db.get(Schedule, m.schedule_a_id)
    b_sched = await db.get(Schedule, m.schedule_b_id)
    a_user = await db.get(User, m.user_a_id)
    b_user = await db.get(User, m.user_b_id)
    return schemas.MatchOut(
        id=m.id,
        tenant_id=m.tenant_id,
        user_a=_match_participant_for(user=a_user, schedule=a_sched, reveal_contact=reveal_contact),
        user_b=_match_participant_for(user=b_user, schedule=b_sched, reveal_contact=reveal_contact),
        score=m.score,
        status=m.status,  # type: ignore[arg-type]
        version=m.version,
        created_at=m.created_at,
    )


async def list_matches(db: AsyncSession, user_id: str) -> list[schemas.MatchOut]:
    uid = uuid.UUID(user_id)
    rows = (
        await db.execute(
            select(Match).where(
                (Match.user_a_id == uid) | (Match.user_b_id == uid),
            )
        )
    ).scalars().all()
    out: list[schemas.MatchOut] = []
    for m in rows:
        out.append(await _match_to_out(db, m, reveal_contact=(m.status == "CONFIRMED")))
    return out


async def confirm_match(
    db: AsyncSession, user_id: str, match_id: uuid.UUID, version: int
) -> schemas.MatchOut:
    m = await db.scalar(select(Match).where(Match.id == match_id).with_for_update())
    if m is None:
        raise HTTPException(404, detail={"code": "not_found"})
    uid = uuid.UUID(user_id)
    if uid not in (m.user_a_id, m.user_b_id):
        raise HTTPException(403, detail={"code": "forbidden"})
    if m.version != version:
        out = await _match_to_out(db, m, reveal_contact=False)
        raise HTTPException(
            409,
            detail={
                "code": "version_mismatch",
                "serverState": out.model_dump(by_alias=True, mode="json"),
            },
        )
    if m.status != "PENDING":
        out = await _match_to_out(db, m, reveal_contact=(m.status == "CONFIRMED"))
        raise HTTPException(
            409,
            detail={
                "code": "invalid_state",
                "serverState": out.model_dump(by_alias=True, mode="json"),
            },
        )
    m.status = "CONFIRMED"
    m.version += 1
    m.updated_at = _now()
    await write_outbox(db, "Match.Confirmed", tenant_id=m.tenant_id, match_id=str(m.id))
    await db.commit()
    return await _match_to_out(db, m, reveal_contact=True)


async def decline_match(
    db: AsyncSession, user_id: str, match_id: uuid.UUID
) -> schemas.MatchOut:
    m = await db.scalar(select(Match).where(Match.id == match_id).with_for_update())
    if m is None:
        raise HTTPException(404, detail={"code": "not_found"})
    uid = uuid.UUID(user_id)
    if uid not in (m.user_a_id, m.user_b_id):
        raise HTTPException(403, detail={"code": "forbidden"})
    if m.status not in ("PENDING", "CONFIRMED"):
        out = await _match_to_out(db, m, reveal_contact=False)
        raise HTTPException(
            409,
            detail={"code": "invalid_state", "serverState": out.model_dump(by_alias=True, mode="json")},
        )
    m.status = "CANCELLED"
    m.version += 1
    m.updated_at = _now()
    await write_outbox(db, "Match.Cancelled", tenant_id=m.tenant_id, match_id=str(m.id))
    await db.commit()
    return await _match_to_out(db, m, reveal_contact=False)


# ---------- Instant bookings ----------

async def get_active_instant_booking(
    db: AsyncSession, user_id: str
) -> schemas.InstantBookingOut | None:
    b = (
        await db.execute(
            select(InstantBooking).where(
                InstantBooking.user_id == uuid.UUID(user_id),
                InstantBooking.status == "SEARCHING",
            )
        )
    ).scalar_one_or_none()
    return _instant_to_out(b) if b else None


async def create_instant_booking(
    db: AsyncSession, user_id: str, body: schemas.InstantBookingIn
) -> schemas.InstantBookingOut:
    uid = uuid.UUID(user_id)
    user = await db.get(User, uid)
    if user is None:
        raise HTTPException(404, detail={"code": "not_found"})
    expires = _now() + timedelta(minutes=INSTANT_BOOKING_EXPIRY_MINUTES)
    b = InstantBooking(
        tenant_id=user.tenant_id,
        user_id=uid,
        origin=from_shape(Point(body.origin.longitude, body.origin.latitude), srid=4326),
        origin_address=body.origin.address,
        destination=from_shape(
            Point(body.destination.longitude, body.destination.latitude), srid=4326
        ),
        destination_address=body.destination.address,
        status="SEARCHING",
        version=1,
        expires_at=expires,
        created_at=_now(),
        updated_at=_now(),
    )
    db.add(b)
    try:
        await db.flush()
    except IntegrityError:
        # Active booking already exists (partial unique index)
        await db.rollback()
        raise HTTPException(
            409,
            detail={"code": "active_booking_exists", "message": "An active instant booking is in progress."},
        )
    await write_outbox(
        db,
        "InstantBooking.Created",
        tenant_id=b.tenant_id,
        booking_id=str(b.id),
        expires_at=expires.isoformat(),
    )
    await db.commit()

    # Expiry is handled by `_expire_searching_instant_bookings` in
    # tasks/outbox_dispatcher.py — runs on the safety poll every 30s and flips
    # any SEARCHING booking past its expires_at to EXPIRED. Sub-30s precision is
    # plenty for a 5-minute SLA.
    return _instant_to_out(b)


async def cancel_instant_booking(
    db: AsyncSession, user_id: str, booking_id: uuid.UUID
) -> None:
    b = await db.get(InstantBooking, booking_id)
    if b is None or str(b.user_id) != user_id:
        raise HTTPException(404, detail={"code": "not_found"})
    if b.status != "SEARCHING":
        return
    b.status = "CANCELLED"
    b.version += 1
    b.updated_at = _now()
    await db.commit()


# ---------- Rides ----------

async def get_active_ride(db: AsyncSession, user_id: str) -> schemas.RideOut | None:
    uid = uuid.UUID(user_id)
    r = (
        await db.execute(
            select(Ride).where(
                ((Ride.driver_user_id == uid) | (Ride.rider_user_id == uid)),
                Ride.status.in_(("SCHEDULED", "ACTIVE")),
            )
        )
    ).scalars().first()
    return _ride_to_out(r) if r else None


async def get_ride(db: AsyncSession, user_id: str, ride_id: uuid.UUID) -> schemas.RideOut:
    r = await db.get(Ride, ride_id)
    if r is None:
        raise HTTPException(404, detail={"code": "not_found"})
    uid = uuid.UUID(user_id)
    if uid not in (r.driver_user_id, r.rider_user_id):
        raise HTTPException(403, detail={"code": "forbidden"})
    return _ride_to_out(r)


def _encode_cursor(created_at: datetime, rid: uuid.UUID) -> str:
    return base64.urlsafe_b64encode(
        json.dumps([created_at.isoformat(), str(rid)]).encode()
    ).decode()


def _decode_cursor(c: str) -> tuple[datetime, uuid.UUID]:
    raw = json.loads(base64.urlsafe_b64decode(c.encode()).decode())
    return datetime.fromisoformat(raw[0]), uuid.UUID(raw[1])


async def list_ride_history(
    db: AsyncSession, user_id: str, *, cursor: str | None, limit: int
) -> schemas.RideHistoryPage:
    uid = uuid.UUID(user_id)
    stmt = select(Ride).where(
        (Ride.driver_user_id == uid) | (Ride.rider_user_id == uid)
    ).order_by(Ride.created_at.desc(), Ride.id.desc()).limit(limit + 1)
    if cursor:
        c_at, c_id = _decode_cursor(cursor)
        stmt = stmt.where(
            (Ride.created_at < c_at) | ((Ride.created_at == c_at) & (Ride.id < c_id))
        )
    rows = (await db.execute(stmt)).scalars().all()
    has_more = len(rows) > limit
    items = rows[:limit]
    nxt = _encode_cursor(items[-1].created_at, items[-1].id) if has_more and items else None
    return schemas.RideHistoryPage(
        items=[_ride_to_out(r) for r in items], next_cursor=nxt
    )


async def start_ride(db: AsyncSession, user_id: str, ride_id: uuid.UUID) -> schemas.RideOut:
    r = await db.scalar(select(Ride).where(Ride.id == ride_id).with_for_update())
    if r is None:
        raise HTTPException(404, detail={"code": "not_found"})
    if str(r.driver_user_id) != user_id:
        raise HTTPException(403, detail={"code": "not_driver"})
    if r.status != "SCHEDULED":
        raise HTTPException(409, detail={"code": "invalid_state"})
    r.status = "ACTIVE"
    r.started_at = _now()
    r.version += 1
    await write_outbox(
        db,
        "Ride.Started",
        tenant_id=r.tenant_id,
        ride_id=str(r.id),
        version=r.version,
    )
    await db.commit()
    return _ride_to_out(r)


async def complete_ride(
    db: AsyncSession, user_id: str, ride_id: uuid.UUID, body: schemas.RideCompleteIn
) -> schemas.RideOut:
    r = await db.scalar(select(Ride).where(Ride.id == ride_id).with_for_update())
    if r is None:
        raise HTTPException(404, detail={"code": "not_found"})
    if str(r.driver_user_id) != user_id:
        raise HTTPException(403, detail={"code": "not_driver"})
    if r.status != "ACTIVE":
        raise HTTPException(409, detail={"code": "invalid_state"})

    # Pull driver's vehicle fuel type for CO2.
    driver_vehicle = (
        await db.execute(select(Vehicle).where(Vehicle.user_id == r.driver_user_id))
    ).scalar_one_or_none()
    fuel = driver_vehicle.fuel_type if driver_vehicle else "PETROL"

    r.distance_km = body.distance_km
    r.occupancy = body.occupancy
    r.fuel_type = fuel
    r.co2_saved_g_per_person = co2_saved_g_per_person(body.distance_km, body.occupancy, fuel)
    r.completed_at = _now()
    r.status = "COMPLETED"
    r.version += 1
    await write_outbox(
        db, "Ride.Completed", tenant_id=r.tenant_id, ride_id=str(r.id)
    )
    await db.commit()
    return _ride_to_out(r)


async def cancel_ride(db: AsyncSession, user_id: str, ride_id: uuid.UUID) -> schemas.RideOut:
    r = await db.scalar(select(Ride).where(Ride.id == ride_id).with_for_update())
    if r is None:
        raise HTTPException(404, detail={"code": "not_found"})
    uid = uuid.UUID(user_id)
    if uid not in (r.driver_user_id, r.rider_user_id):
        raise HTTPException(403, detail={"code": "forbidden"})
    if r.status not in ("SCHEDULED", "ACTIVE"):
        raise HTTPException(409, detail={"code": "invalid_state"})
    r.status = "CANCELLED"
    r.version += 1
    await write_outbox(db, "Ride.Cancelled", tenant_id=r.tenant_id, ride_id=str(r.id))
    await db.commit()
    return _ride_to_out(r)


# ---------- Ratings ----------

async def create_rating(
    db: AsyncSession, user_id: str, ride_id: uuid.UUID, body: schemas.RatingIn
) -> schemas.RatingOut:
    r = await db.get(Ride, ride_id)
    if r is None:
        raise HTTPException(404, detail={"code": "not_found"})
    uid = uuid.UUID(user_id)
    if uid not in (r.driver_user_id, r.rider_user_id):
        raise HTTPException(403, detail={"code": "forbidden"})
    if r.status != "COMPLETED":
        raise HTTPException(409, detail={"code": "ride_not_completed"})
    ratee = r.rider_user_id if uid == r.driver_user_id else r.driver_user_id
    rating = Rating(
        tenant_id=r.tenant_id,
        ride_id=r.id,
        rater_user_id=uid,
        ratee_user_id=ratee,
        stars=body.stars,
        text=body.text,
        created_at=_now(),
    )
    db.add(rating)
    try:
        await db.flush()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, detail={"code": "already_rated"})
    await write_outbox(
        db, "Rating.Created", tenant_id=r.tenant_id, rating_id=str(rating.id), ride_id=str(r.id)
    )
    await db.commit()
    return schemas.RatingOut.model_validate(rating)


# ---------- Auxiliary helpers consumed by realtime/sio.py ----------

async def user_belongs_to_ride(db: AsyncSession, user_id: str, ride_id: str) -> bool:
    r = await db.get(Ride, uuid.UUID(ride_id))
    if r is None:
        return False
    uid = uuid.UUID(user_id)
    return uid in (r.driver_user_id, r.rider_user_id)


async def user_is_driver_of_active_ride(
    db: AsyncSession, user_id: str, ride_id: uuid.UUID
) -> bool:
    r = await db.get(Ride, ride_id)
    if r is None:
        return False
    return str(r.driver_user_id) == user_id and r.status == "ACTIVE"


async def get_ride_snapshot(db: AsyncSession, ride_id: str) -> dict:
    r = await db.get(Ride, uuid.UUID(ride_id))
    if r is None:
        return {"rideId": ride_id, "status": "UNKNOWN"}
    return {
        "rideId": str(r.id),
        "status": r.status,
        "version": r.version,
    }
