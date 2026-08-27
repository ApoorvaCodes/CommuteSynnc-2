"""Location ingest (HTTP, not WS — batched POST is more network-resilient and
survives backgrounding better than long-lived WS emits). See CommuteSync.md §5.2.

Pipeline:
  1. Validate + auth (driver of an active ride).
  2. ZADD points to a sorted set keyed `ride:{id}:locations`, score=sequence.
  3. Trim to LOCATION_RING_MAX_ENTRIES.
  4. Throttle fanout to one emit per LOCATION_FANOUT_THROTTLE_SECONDS per ride.
"""

import uuid

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.deps import ClaimsDep, DbDep
from app.domain.policies import (
    LOCATION_FANOUT_THROTTLE_SECONDS,
    LOCATION_RING_MAX_ENTRIES,
    LOCATION_RING_TTL_SECONDS,
)
from app.modules.realtime.sio import sio
from app.modules.rides.service import user_is_driver_of_active_ride
from app.redis_client import get_redis, throttle_ok

router = APIRouter()


class _CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class LocationPoint(_CamelModel):
    lat: float
    lng: float
    sequence: int
    recorded_at: str


class LocationBatch(_CamelModel):
    points: list[LocationPoint] = Field(..., min_length=1, max_length=20)


@router.post("/api/rides/{ride_id}/location", status_code=204)
async def ingest_location(
    ride_id: uuid.UUID, body: LocationBatch, claims: ClaimsDep, db: DbDep
):
    if not await user_is_driver_of_active_ride(db, claims["sub"], ride_id):
        raise HTTPException(403, detail={"code": "not_driver"})

    r = await get_redis()
    key = f"ride:{ride_id}:locations"

    pipe = r.pipeline()
    for p in body.points:
        pipe.zadd(key, {f"{p.lat},{p.lng},{p.recorded_at}": p.sequence})
    # Cap the ring at LOCATION_RING_MAX_ENTRIES — drops the oldest entries.
    pipe.zremrangebyrank(key, 0, -(LOCATION_RING_MAX_ENTRIES + 1))
    pipe.expire(key, LOCATION_RING_TTL_SECONDS)
    await pipe.execute()

    last = body.points[-1]
    if await throttle_ok(
        r, f"ride:{ride_id}:throttle", window_seconds=LOCATION_FANOUT_THROTTLE_SECONDS
    ):
        await sio.emit(
            "location:update",
            {
                "rideId": str(ride_id),
                "lat": last.lat,
                "lng": last.lng,
                "sequence": last.sequence,
                "recordedAt": last.recorded_at,
            },
            room=f"ride:{ride_id}",
        )
