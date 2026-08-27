"""Platform outbox handlers — fan notifications out when domain events fire.
Imported by the worker on boot so the @on(...) decorators register before the
outbox dispatcher runs."""

import uuid

from app.db import SessionLocal
from app.events import on
from app.modules.identity.models import User
from app.modules.platform.service import deliver_notification
from app.tenant_ctx import with_tenant


@on("Match.Found")
async def _on_match_found(payload: dict) -> None:
    tenant_id = uuid.UUID(payload["tenant_id"])
    match_id = payload["match_id"]
    user_a = uuid.UUID(payload["user_a_id"])
    user_b = uuid.UUID(payload["user_b_id"])
    async with with_tenant(tenant_id):
        async with SessionLocal() as db:
            for uid in (user_a, user_b):
                await deliver_notification(
                    db,
                    tenant_id=tenant_id,
                    user_id=uid,
                    kind="match:found",
                    title="New ridemate match",
                    body="We found a potential commute match for you.",
                    data={"matchId": match_id},
                )


@on("Match.Confirmed")
async def _on_match_confirmed(payload: dict) -> None:
    tenant_id = uuid.UUID(payload["tenant_id"])
    match_id = payload["match_id"]
    async with with_tenant(tenant_id):
        async with SessionLocal() as db:
            # Notify the other party that the match is confirmed.
            from app.modules.rides.models import Match

            m = await db.get(Match, uuid.UUID(match_id))
            if m is None:
                return
            for uid in (m.user_a_id, m.user_b_id):
                await deliver_notification(
                    db,
                    tenant_id=tenant_id,
                    user_id=uid,
                    kind="match:confirmed",
                    title="Match confirmed",
                    body="Your ride is locked in. Contact details are now visible.",
                    data={"matchId": match_id},
                )


@on("Ride.Started")
async def _on_ride_started(payload: dict) -> None:
    tenant_id = uuid.UUID(payload["tenant_id"])
    ride_id = payload["ride_id"]
    version = int(payload.get("version", 1))
    # Push status to the ride room directly via Socket.IO (bypasses notification table —
    # this is a lightweight transient event, not a persistent notification).
    from app.modules.realtime.sio import sio

    await sio.emit(
        "ride:status",
        {"rideId": ride_id, "status": "ACTIVE", "version": version},
        room=f"ride:{ride_id}",
    )


@on("Ride.Completed")
async def _on_ride_completed(payload: dict) -> None:
    tenant_id = uuid.UUID(payload["tenant_id"])
    ride_id = payload["ride_id"]
    async with with_tenant(tenant_id):
        async with SessionLocal() as db:
            from app.modules.rides.models import Ride

            r = await db.get(Ride, uuid.UUID(ride_id))
            if r is None:
                return
            for uid in (r.driver_user_id, r.rider_user_id):
                await deliver_notification(
                    db,
                    tenant_id=tenant_id,
                    user_id=uid,
                    kind="ride:rate-reminder",
                    title="Rate your ride",
                    body="How was your last ride? Tap to rate.",
                    data={"rideId": ride_id},
                )
