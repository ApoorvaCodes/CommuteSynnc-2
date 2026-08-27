"""Platform service: reports + auto-suspension, devices, dashboard/home BFF,
notification persistence + delivery routing."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.policies import (
    REPORT_AUTOSUSPEND_DISTINCT_REPORTERS,
    REPORT_AUTOSUSPEND_WINDOW_DAYS,
    SUSPEND_DURATION_DAYS,
)
from app.modules.identity.models import Device, User
from app.modules.platform import schemas
from app.modules.platform.models import Notification, Report
from app.modules.platform.notifications import send_fcm
from app.modules.realtime.sio import sio
from app.modules.rides.models import InstantBooking, Match, Rating, Ride, Schedule
from app.outbox import write_outbox
from app.redis_client import get_redis


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


# ---------- Reports ----------

async def create_report(
    db: AsyncSession, reporter_user_id: str, body: schemas.ReportIn
) -> schemas.ReportOut:
    reporter = await db.get(User, uuid.UUID(reporter_user_id))
    if reporter is None:
        raise HTTPException(404, detail={"code": "not_found"})
    if str(body.target_user_id) == reporter_user_id:
        raise HTTPException(400, detail={"code": "self_report"})

    rep = Report(
        tenant_id=reporter.tenant_id,
        ride_id=body.ride_id,
        reporter_user_id=reporter.id,
        target_user_id=body.target_user_id,
        category=body.category,
        description=body.description,
        status="OPEN",
        created_at=_now(),
    )
    db.add(rep)
    await db.flush()

    # Auto-suspension if N distinct reporters within window_days.
    window_start = _now() - timedelta(days=REPORT_AUTOSUSPEND_WINDOW_DAYS)
    distinct_reporters = (
        await db.execute(
            select(func.count(func.distinct(Report.reporter_user_id)))
            .where(
                Report.target_user_id == body.target_user_id,
                Report.status == "OPEN",
                Report.created_at >= window_start,
            )
        )
    ).scalar_one()

    if distinct_reporters >= REPORT_AUTOSUSPEND_DISTINCT_REPORTERS:
        target = await db.get(User, body.target_user_id)
        if target is not None:
            target.is_suspended_until = _now() + timedelta(days=SUSPEND_DURATION_DAYS)
            await write_outbox(
                db,
                "User.Suspended",
                tenant_id=target.tenant_id,
                user_id=str(target.id),
                until=target.is_suspended_until.isoformat(),
            )

    await write_outbox(
        db,
        "Report.Created",
        tenant_id=reporter.tenant_id,
        report_id=str(rep.id),
        target_user_id=str(body.target_user_id),
    )
    await db.commit()
    return schemas.ReportOut.model_validate(rep)


# ---------- Devices ----------

async def upsert_device(
    db: AsyncSession, user_id: str, body: schemas.DeviceUpsertIn
) -> schemas.DeviceOut:
    uid = uuid.UUID(user_id)
    user = await db.get(User, uid)
    if user is None:
        raise HTTPException(404, detail={"code": "not_found"})

    d = (
        await db.execute(
            select(Device).where(
                Device.user_id == uid, Device.device_fingerprint == body.device_fingerprint
            )
        )
    ).scalar_one_or_none()
    now = _now()
    if d is None:
        d = Device(
            user_id=uid,
            tenant_id=user.tenant_id,
            device_fingerprint=body.device_fingerprint,
            platform=body.platform,
            fcm_token=body.fcm_token,
            last_seen_at=now,
            created_at=now,
        )
        db.add(d)
    else:
        d.platform = body.platform
        d.fcm_token = body.fcm_token
        d.last_seen_at = now
    await db.commit()
    return schemas.DeviceOut.model_validate(d)


async def delete_device(db: AsyncSession, user_id: str, device_id: uuid.UUID) -> None:
    d = await db.get(Device, device_id)
    if d is None or str(d.user_id) != user_id:
        raise HTTPException(404, detail={"code": "not_found"})
    await db.delete(d)
    await db.commit()


# ---------- Stats / dashboard / home ----------

EMISSION_FUEL_FALLBACK = "PETROL"
RIDE_FARE_PER_KM = 12.0  # rough INR/km used for "money saved" surface


async def _compute_stats(db: AsyncSession, user_id: uuid.UUID) -> schemas.UserStats:
    rides = (
        await db.execute(
            select(Ride).where(
                ((Ride.driver_user_id == user_id) | (Ride.rider_user_id == user_id)),
                Ride.status == "COMPLETED",
            )
        )
    ).scalars().all()
    total_co2_g = sum((r.co2_saved_g_per_person or 0) for r in rides)
    total_distance = sum((r.distance_km or 0) for r in rides)
    money_saved = total_distance * RIDE_FARE_PER_KM * 0.5  # naive "shared fare" proxy

    # Regular ridemates: distinct other-party with >= 3 completed rides.
    counts: dict[uuid.UUID, int] = {}
    for r in rides:
        other = r.rider_user_id if r.driver_user_id == user_id else r.driver_user_id
        counts[other] = counts.get(other, 0) + 1
    regular = sum(1 for c in counts.values() if c >= 3)

    return schemas.UserStats(
        money_saved=round(money_saved, 2),
        co2_reduced=round(total_co2_g / 1000.0, 3),
        rides_completed=len(rides),
        regular_ridemates=regular,
    )


async def _ride_to_out(r: Ride):
    from app.modules.rides.schemas import RideOut

    return RideOut.model_validate(r)


async def _upcoming_matches(
    db: AsyncSession, user_id: uuid.UUID, *, limit: int
):
    from app.modules.rides.service import _match_to_out

    rows = (
        await db.execute(
            select(Match)
            .where(
                ((Match.user_a_id == user_id) | (Match.user_b_id == user_id)),
                Match.status == "PENDING",
            )
            .order_by(Match.created_at.desc())
            .limit(limit)
        )
    ).scalars().all()
    return [await _match_to_out(db, m, reveal_contact=False) for m in rows]


async def _recent_rides(db: AsyncSession, user_id: uuid.UUID, *, limit: int):
    rows = (
        await db.execute(
            select(Ride)
            .where(
                ((Ride.driver_user_id == user_id) | (Ride.rider_user_id == user_id)),
                Ride.status == "COMPLETED",
            )
            .order_by(Ride.completed_at.desc())
            .limit(limit)
        )
    ).scalars().all()
    return [await _ride_to_out(r) for r in rows]


async def _pending_ratings(db: AsyncSession, user_id: uuid.UUID) -> list[schemas.PendingRating]:
    rides = (
        await db.execute(
            select(Ride)
            .where(
                ((Ride.driver_user_id == user_id) | (Ride.rider_user_id == user_id)),
                Ride.status == "COMPLETED",
            )
            .order_by(Ride.completed_at.desc())
            .limit(20)
        )
    ).scalars().all()
    out: list[schemas.PendingRating] = []
    for r in rides:
        already = (
            await db.execute(
                select(Rating).where(
                    Rating.ride_id == r.id, Rating.rater_user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if already:
            continue
        other_id = r.rider_user_id if r.driver_user_id == user_id else r.driver_user_id
        other = await db.get(User, other_id)
        if other is not None:
            out.append(
                schemas.PendingRating(
                    ride_id=r.id, other_user_id=other.id, other_user_name=other.name
                )
            )
    return out


async def get_dashboard(db: AsyncSession, user_id: str) -> schemas.DashboardOut:
    uid = uuid.UUID(user_id)
    stats = await _compute_stats(db, uid)
    active = (
        await db.execute(
            select(Ride).where(
                ((Ride.driver_user_id == uid) | (Ride.rider_user_id == uid)),
                Ride.status.in_(("SCHEDULED", "ACTIVE")),
            )
        )
    ).scalars().first()
    return schemas.DashboardOut(
        stats=stats,
        active_ride=(await _ride_to_out(active) if active else None),
        upcoming_matches=await _upcoming_matches(db, uid, limit=5),
        recent_rides=await _recent_rides(db, uid, limit=10),
        pending_ratings=await _pending_ratings(db, uid),
    )


async def get_home(db: AsyncSession, user_id: str) -> schemas.HomeOut:
    uid = uuid.UUID(user_id)
    stats = await _compute_stats(db, uid)
    active = (
        await db.execute(
            select(Ride).where(
                ((Ride.driver_user_id == uid) | (Ride.rider_user_id == uid)),
                Ride.status.in_(("SCHEDULED", "ACTIVE")),
            )
        )
    ).scalars().first()
    upcoming = await _upcoming_matches(db, uid, limit=1)
    return schemas.HomeOut(
        stats=stats,
        active_ride=(await _ride_to_out(active) if active else None),
        next_match=(upcoming[0] if upcoming else None),
    )


# ---------- Notification dispatch ----------

async def deliver_notification(
    db: AsyncSession,
    *,
    tenant_id: uuid.UUID,
    user_id: uuid.UUID,
    kind: str,
    title: str,
    body: str,
    data: dict[str, Any] | None = None,
) -> None:
    """Route a notification: realtime if user has an open Socket.IO session,
    otherwise FCM to all registered devices. Always persist a notifications row."""
    data = data or {}
    delivered_via = "inapp"

    r = await get_redis()
    has_realtime = bool(
        await r.keys(f"user:{user_id}:conn:*")
    )

    if has_realtime:
        await sio.emit(kind, {"title": title, "body": body, "data": data}, room=f"user:{user_id}")
        delivered_via = "realtime"
    else:
        rows = (
            await db.execute(
                select(Device).where(
                    Device.user_id == user_id, Device.fcm_token.is_not(None)
                )
            )
        ).scalars().all()
        any_sent = False
        for d in rows:
            if d.fcm_token:
                ok = await send_fcm(d.fcm_token, title, body, {"kind": kind, **data})
                any_sent = any_sent or ok
        delivered_via = "fcm" if any_sent else "inapp"

    db.add(
        Notification(
            tenant_id=tenant_id,
            user_id=user_id,
            kind=kind,
            title=title,
            body=body,
            data=data,
            delivered_via=delivered_via,
            created_at=_now(),
        )
    )
    await db.commit()
