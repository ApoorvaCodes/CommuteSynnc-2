"""Identity HTTP routes (mvp-fastapi.md §7).

Routes apply rate limits via slowapi. Tenant scoping is automatic — TenantResolutionMiddleware
sets the ContextVar from the bearer token, and the engine `begin` listener issues SET LOCAL.
"""

import uuid

from fastapi import APIRouter, Request, status
from fastapi.responses import RedirectResponse

from app.deps import ClaimsDep, DbDep
from app.modules.identity import schemas, service
from app.ratelimit import limiter

router = APIRouter()


# ---------- Auth ----------

@router.post("/auth/register", response_model=schemas.RegisterResponse, status_code=201)
@limiter.limit("10/minute")
async def register(request: Request, body: schemas.RegisterRequest, db: DbDep):
    return await service.register_user(db, body)


@router.get("/auth/verify")
async def verify(request: Request, token: str, db: DbDep):
    redirect = await service.verify_email(db, token)
    return RedirectResponse(url=redirect, status_code=302)


@router.post("/auth/resend-verification")
@limiter.limit("3/minute")
async def resend_verification(request: Request, body: schemas.ResendRequest, db: DbDep):
    return await service.resend_verification(db, str(body.email))


@router.post("/auth/login", response_model=schemas.LoginResponse)
@limiter.limit("60/minute")
async def login(request: Request, body: schemas.LoginRequest, db: DbDep):
    return await service.login(db, body)


@router.post("/auth/refresh", response_model=schemas.LoginResponse)
@limiter.limit("30/minute")
async def refresh(request: Request, body: schemas.RefreshRequest, db: DbDep):
    return await service.refresh_tokens(db, body)


@router.post("/auth/logout", status_code=204)
async def logout(claims: ClaimsDep, db: DbDep):
    await service.logout(db, claims["sub"], claims.get("device_id", ""))


# ---------- Profile ----------

@router.get("/api/me", response_model=schemas.UserOut)
async def me(claims: ClaimsDep, db: DbDep):
    return await service.get_me(db, claims["sub"])


@router.patch("/api/me", response_model=schemas.UserOut)
async def update_me(body: schemas.UserPatch, claims: ClaimsDep, db: DbDep):
    return await service.update_me(db, claims["sub"], body)


# ---------- Vehicle ----------

@router.get("/api/me/vehicle", response_model=schemas.VehicleOut | None)
async def get_vehicle(claims: ClaimsDep, db: DbDep):
    return await service.get_vehicle(db, claims["sub"])


@router.put("/api/me/vehicle", response_model=schemas.VehicleOut)
async def upsert_vehicle(body: schemas.VehicleIn, claims: ClaimsDep, db: DbDep):
    return await service.upsert_vehicle(db, claims["sub"], body)


# ---------- Saved locations ----------

@router.get("/api/me/saved-locations", response_model=list[schemas.SavedLocationOut])
async def list_saved(claims: ClaimsDep, db: DbDep):
    return await service.list_saved_locations(db, claims["sub"])


@router.post(
    "/api/me/saved-locations",
    response_model=schemas.SavedLocationOut,
    status_code=201,
)
async def create_saved(body: schemas.SavedLocationIn, claims: ClaimsDep, db: DbDep):
    return await service.create_saved_location(db, claims["sub"], body)


@router.patch("/api/me/saved-locations/{loc_id}", response_model=schemas.SavedLocationOut)
async def update_saved(
    loc_id: uuid.UUID, body: schemas.SavedLocationPatch, claims: ClaimsDep, db: DbDep
):
    return await service.update_saved_location(db, claims["sub"], loc_id, body)


@router.delete("/api/me/saved-locations/{loc_id}", status_code=204)
async def delete_saved(loc_id: uuid.UUID, claims: ClaimsDep, db: DbDep):
    await service.delete_saved_location(db, claims["sub"], loc_id)
