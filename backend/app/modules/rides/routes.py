"""Rides HTTP routes (mvp-fastapi.md §8). Real-time (Socket.IO + location ingest)
lives in modules/realtime/routes.py."""

import uuid

from fastapi import APIRouter, Query, Request, status
from fastapi.responses import Response

from app.deps import ClaimsDep, DbDep
from app.modules.rides import schemas, service
from app.ratelimit import limiter

router = APIRouter()


# ---------- Schedules ----------

@router.get("/api/schedules", response_model=list[schemas.ScheduleOut])
async def list_schedules(claims: ClaimsDep, db: DbDep):
    return await service.list_schedules(db, claims["sub"])


@router.post("/api/schedules", response_model=schemas.ScheduleOut, status_code=201)
@limiter.limit("60/minute")
async def create_schedule(
    request: Request, body: schemas.ScheduleIn, claims: ClaimsDep, db: DbDep
):
    return await service.create_schedule(db, claims["sub"], body)


@router.patch("/api/schedules/{schedule_id}", response_model=schemas.ScheduleOut)
async def update_schedule(
    schedule_id: uuid.UUID,
    body: schemas.SchedulePatch,
    claims: ClaimsDep,
    db: DbDep,
):
    return await service.update_schedule(db, claims["sub"], schedule_id, body)


@router.delete("/api/schedules/{schedule_id}", status_code=204)
async def delete_schedule(schedule_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    await service.delete_schedule(db, claims["sub"], schedule_id)


# ---------- Matches ----------

@router.get("/api/matches", response_model=list[schemas.MatchOut])
async def list_matches(claims: ClaimsDep, db: DbDep):
    return await service.list_matches(db, claims["sub"])


@router.post("/api/matches/{match_id}/confirm", response_model=schemas.MatchOut)
@limiter.limit("60/minute")
async def confirm_match(
    request: Request,
    match_id: uuid.UUID,
    body: schemas.MatchVersionedRequest,
    claims: ClaimsDep,
    db: DbDep,
):
    return await service.confirm_match(db, claims["sub"], match_id, body.version)


@router.post("/api/matches/{match_id}/decline", response_model=schemas.MatchOut)
async def decline_match(match_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    return await service.decline_match(db, claims["sub"], match_id)


# ---------- Instant bookings ----------

@router.get(
    "/api/instant-bookings/active",
    response_model=schemas.InstantBookingOut | None,
)
async def active_instant_booking(claims: ClaimsDep, db: DbDep):
    return await service.get_active_instant_booking(db, claims["sub"])


@router.post(
    "/api/instant-bookings",
    response_model=schemas.InstantBookingOut,
    status_code=201,
)
@limiter.limit("12/minute")
async def create_instant_booking(
    request: Request,
    body: schemas.InstantBookingIn,
    claims: ClaimsDep,
    db: DbDep,
):
    return await service.create_instant_booking(db, claims["sub"], body)


@router.post("/api/instant-bookings/{booking_id}/cancel", status_code=204)
async def cancel_instant_booking(booking_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    await service.cancel_instant_booking(db, claims["sub"], booking_id)


# ---------- Rides ----------

@router.get("/api/rides/active", response_model=schemas.RideOut | None)
async def active_ride(claims: ClaimsDep, db: DbDep):
    return await service.get_active_ride(db, claims["sub"])


@router.get("/api/rides", response_model=schemas.RideHistoryPage)
async def list_rides(
    claims: ClaimsDep,
    db: DbDep,
    cursor: str | None = Query(None),
    limit: int = Query(20, ge=1, le=100),
):
    return await service.list_ride_history(db, claims["sub"], cursor=cursor, limit=limit)


@router.get("/api/rides/{ride_id}", response_model=schemas.RideOut)
async def get_ride(ride_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    return await service.get_ride(db, claims["sub"], ride_id)


@router.post("/api/rides/{ride_id}/start", response_model=schemas.RideOut)
async def start_ride(ride_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    return await service.start_ride(db, claims["sub"], ride_id)


@router.post("/api/rides/{ride_id}/complete", response_model=schemas.RideOut)
async def complete_ride(
    ride_id: uuid.UUID, body: schemas.RideCompleteIn, claims: ClaimsDep, db: DbDep
):
    return await service.complete_ride(db, claims["sub"], ride_id, body)


@router.post("/api/rides/{ride_id}/cancel", response_model=schemas.RideOut)
async def cancel_ride(ride_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    return await service.cancel_ride(db, claims["sub"], ride_id)


@router.post(
    "/api/rides/{ride_id}/ratings",
    response_model=schemas.RatingOut,
    status_code=201,
)
async def rate_ride(
    ride_id: uuid.UUID, body: schemas.RatingIn, claims: ClaimsDep, db: DbDep
):
    return await service.create_rating(db, claims["sub"], ride_id, body)
