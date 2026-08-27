"""Pydantic v2 schemas for the identity module. camelCase wire shape via
`alias_generator=to_camel`; `populate_by_name=True` lets us still build instances
from snake_case kwargs in service code."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field
from pydantic.alias_generators import to_camel


class _CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


# ---------- Auth ----------

class RegisterRequest(_CamelModel):
    name: str = Field(..., max_length=128)
    email: EmailStr
    password: str = Field(..., min_length=6)
    department: str = Field(..., max_length=128)
    phone: str | None = Field(None, max_length=32)
    device_fingerprint: str | None = None
    device_platform: Literal["ios", "android", "web"] | None = None


class LoginRequest(_CamelModel):
    email: EmailStr
    password: str
    device_fingerprint: str
    device_platform: Literal["ios", "android", "web"]


class TokenPair(_CamelModel):
    access_token: str
    refresh_token: str
    expires_at: int  # epoch ms


class RefreshRequest(_CamelModel):
    refresh_token: str
    device_fingerprint: str


class ResendRequest(_CamelModel):
    email: EmailStr


# ---------- User ----------

class UserOut(_CamelModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    email: EmailStr
    name: str
    department: str | None = None
    year: str | None = None
    phone: str | None = None
    contact_email: EmailStr | None = None
    profile_complete: bool
    trust_level: int
    created_at: datetime


class UserPatch(_CamelModel):
    name: str | None = None
    department: str | None = None
    year: str | None = None
    phone: str | None = None
    contact_email: EmailStr | None = None


class RegisterResponse(_CamelModel):
    verification_sent: Literal[True] = True
    user: UserOut


class LoginResponse(_CamelModel):
    user: UserOut
    tokens: TokenPair


# ---------- Vehicle ----------

class VehicleIn(_CamelModel):
    fuel_type: Literal["PETROL", "DIESEL", "CNG", "HYBRID", "ELECTRIC"]
    seats: int = Field(default=4, ge=2, le=8)
    make: str | None = None
    model: str | None = None
    registration_plate: str | None = None


class VehicleOut(VehicleIn):
    id: uuid.UUID
    user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


# ---------- Saved location ----------

class LatLng(_CamelModel):
    latitude: float
    longitude: float
    address: str
    short_name: str


class SavedLocationIn(_CamelModel):
    label: Literal["HOME", "WORK", "OTHER"]
    name: str = Field(..., max_length=128)
    location: LatLng


class SavedLocationPatch(_CamelModel):
    label: Literal["HOME", "WORK", "OTHER"] | None = None
    name: str | None = None
    location: LatLng | None = None


class SavedLocationOut(_CamelModel):
    id: uuid.UUID
    user_id: uuid.UUID
    label: Literal["HOME", "WORK", "OTHER"]
    name: str
    location: LatLng
    created_at: datetime
