"""Platform HTTP routes (mvp-fastapi.md §10): reports, devices, dashboard, home,
places-search proxy."""

import uuid

from fastapi import APIRouter, Query, Request

from app.deps import ClaimsDep, DbDep
from app.modules.platform import schemas, service
from app.modules.rides.geocoding import GeocodingService
from app.ratelimit import limiter

router = APIRouter()

# A single shared geocoding client. httpx.AsyncClient owns a connection pool — keep
# one for the process lifetime.
_geocoder = GeocodingService()


# ---------- Reports ----------

@router.post("/api/reports", response_model=schemas.ReportOut, status_code=201)
@limiter.limit("10/minute")
async def report_user(
    request: Request, body: schemas.ReportIn, claims: ClaimsDep, db: DbDep
):
    return await service.create_report(db, claims["sub"], body)


# ---------- Devices ----------

@router.put("/api/me/devices", response_model=schemas.DeviceOut)
async def upsert_device(
    body: schemas.DeviceUpsertIn, claims: ClaimsDep, db: DbDep
):
    return await service.upsert_device(db, claims["sub"], body)


@router.delete("/api/me/devices/{device_id}", status_code=204)
async def delete_device(device_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    await service.delete_device(db, claims["sub"], device_id)


# ---------- Dashboard / Home ----------

@router.get("/api/dashboard", response_model=schemas.DashboardOut)
async def dashboard(claims: ClaimsDep, db: DbDep):
    return await service.get_dashboard(db, claims["sub"])


@router.get("/api/home", response_model=schemas.HomeOut)
async def home(claims: ClaimsDep, db: DbDep):
    return await service.get_home(db, claims["sub"])


# ---------- Places search ----------

@router.get("/api/places/search", response_model=list[schemas.PlaceSuggestion])
@limiter.limit("60/minute")
async def places_search(request: Request, q: str = Query(..., min_length=1, max_length=128)):
    return await _geocoder.autocomplete(q)


@router.get("/api/places/{place_id}/details", response_model=schemas.PlaceDetail)
@limiter.limit("60/minute")
async def place_details(request: Request, place_id: str):
    result = await _geocoder.place_details(place_id)
    if result is None:
        from fastapi import HTTPException
        raise HTTPException(502, detail={"code": "geocode_failed", "message": "Could not resolve place details"})
    return result
