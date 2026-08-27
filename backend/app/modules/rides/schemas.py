"""Pydantic v2 schemas for the rides module. camelCase wire shape; the mobile app's
TypeScript types match these exactly so no remapping is needed in services/."""

import uuid
from datetime import datetime, time as dtime
from decimal import Decimal
from typing import Literal, Any

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.modules.identity.schemas import LatLng


class _CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


DayOfWeek = Literal["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]


# ---------- Schedule ----------

class ScheduleIn(_CamelModel):
    role: Literal["DRIVER", "RIDER"]
    origin: LatLng
    destination: LatLng
    departure_time: str  # HH:MM 24h
    days_of_week: list[DayOfWeek] = Field(..., min_length=1)
    preferences: dict[str, Any] | None = None


class SchedulePatch(_CamelModel):
    role: Literal["DRIVER", "RIDER"] | None = None
    origin: LatLng | None = None
    destination: LatLng | None = None
    departure_time: str | None = None
    days_of_week: list[DayOfWeek] | None = None
    preferences: dict[str, Any] | None = None
    is_active: bool | None = None
    version: int


class ScheduleOut(_CamelModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    user_id: uuid.UUID
    role: Literal["DRIVER", "RIDER"]
    origin: LatLng
    destination: LatLng
    departure_time: str
    days_of_week: list[DayOfWeek]
    preferences: dict[str, Any] | None = None
    is_active: bool
    version: int
    created_at: datetime
    updated_at: datetime


# ---------- Match ----------

class ContactDetails(_CamelModel):
    phone: str | None = None
    email: str | None = None


class MatchParticipant(_CamelModel):
    user_id: uuid.UUID
    name: str
    department: str | None = None
    role: Literal["DRIVER", "RIDER"]
    origin: LatLng
    destination: LatLng
    contact_details: ContactDetails | None = None
    departure_time: str | None = None
    days_of_week: list[str] | None = None


class MatchOut(_CamelModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    user_a: MatchParticipant
    user_b: MatchParticipant
    score: float
    status: Literal["PENDING", "CONFIRMED", "CANCELLED"]
    version: int
    created_at: datetime


class MatchVersionedRequest(_CamelModel):
    version: int


# ---------- Instant booking ----------

class InstantBookingIn(_CamelModel):
    origin: LatLng
    destination: LatLng


class InstantBookingOut(_CamelModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    user_id: uuid.UUID
    origin: LatLng
    destination: LatLng
    status: Literal["SEARCHING", "MATCHED", "EXPIRED", "CANCELLED"]
    version: int
    expires_at: datetime
    matched_ride_id: uuid.UUID | None = None
    created_at: datetime


# ---------- Ride ----------

class RideOut(_CamelModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    match_id: uuid.UUID | None = None
    instant_booking_id: uuid.UUID | None = None
    driver_user_id: uuid.UUID
    rider_user_id: uuid.UUID
    status: Literal["SCHEDULED", "ACTIVE", "COMPLETED", "CANCELLED"]
    version: int
    started_at: datetime | None = None
    completed_at: datetime | None = None
    distance_km: float | None = None
    occupancy: int | None = None
    fuel_type: str | None = None
    co2_saved_g_per_person: int | None = None
    actual_fare_inr: Decimal | None = None
    origin_address: str | None = None
    destination_address: str | None = None
    created_at: datetime


class RideCompleteIn(_CamelModel):
    distance_km: float = Field(..., gt=0)
    occupancy: int = Field(..., ge=1, le=8)


class RideHistoryPage(_CamelModel):
    items: list[RideOut]
    next_cursor: str | None = None


# ---------- Rating ----------

class RatingIn(_CamelModel):
    stars: int = Field(..., ge=1, le=5)
    text: str | None = None


class RatingOut(_CamelModel):
    id: uuid.UUID
    ride_id: uuid.UUID
    rater_user_id: uuid.UUID
    ratee_user_id: uuid.UUID
    stars: int
    text: str | None = None
    created_at: datetime
