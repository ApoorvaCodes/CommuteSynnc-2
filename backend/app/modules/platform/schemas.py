import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from app.modules.rides.schemas import MatchOut, RideOut


class _CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


# ---------- Reports ----------

class ReportIn(_CamelModel):
    target_user_id: uuid.UUID
    ride_id: uuid.UUID | None = None
    category: Literal[
        "HARASSMENT", "UNSAFE_DRIVING", "NO_SHOW", "INAPPROPRIATE", "OTHER"
    ]
    description: str | None = Field(None, max_length=2048)


class ReportOut(_CamelModel):
    id: uuid.UUID
    target_user_id: uuid.UUID
    ride_id: uuid.UUID | None = None
    category: str
    description: str | None = None
    status: Literal["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"]
    created_at: datetime


# ---------- Devices ----------

class DeviceUpsertIn(_CamelModel):
    device_fingerprint: str
    platform: Literal["ios", "android", "web"]
    fcm_token: str | None = None


class DeviceOut(_CamelModel):
    id: uuid.UUID
    device_fingerprint: str
    platform: str
    fcm_token: str | None = None
    last_seen_at: datetime


# ---------- Stats / Dashboard / Home ----------

class UserStats(_CamelModel):
    money_saved: float
    co2_reduced: float  # kilograms
    rides_completed: int
    regular_ridemates: int


class PendingRating(_CamelModel):
    ride_id: uuid.UUID
    other_user_id: uuid.UUID
    other_user_name: str


class DashboardOut(_CamelModel):
    stats: UserStats
    active_ride: RideOut | None = None
    upcoming_matches: list[MatchOut]
    recent_rides: list[RideOut]
    pending_ratings: list[PendingRating]


class HomeOut(_CamelModel):
    stats: UserStats
    active_ride: RideOut | None = None
    next_match: MatchOut | None = None


# ---------- Notifications ----------

class NotificationOut(_CamelModel):
    id: uuid.UUID
    kind: str
    title: str
    body: str
    data: dict
    delivered_via: str
    read_at: datetime | None = None
    created_at: datetime


# ---------- Places search ----------

class PlaceSuggestion(_CamelModel):
    id: str | None = None
    text: str | None = None
    structured: dict | None = None
    source: str


class PlaceDetail(_CamelModel):
    latitude: float
    longitude: float
    address: str
    short_name: str
