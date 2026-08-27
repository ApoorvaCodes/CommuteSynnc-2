"""String enums used across modules. Stored as VARCHAR in Postgres so we can extend
without an enum-type ALTER. Values match the wire shape the mobile app expects."""

from enum import StrEnum


class RideRole(StrEnum):
    DRIVER = "DRIVER"
    RIDER = "RIDER"


class FuelType(StrEnum):
    PETROL = "PETROL"
    DIESEL = "DIESEL"
    CNG = "CNG"
    HYBRID = "HYBRID"
    ELECTRIC = "ELECTRIC"


class SavedLocationLabel(StrEnum):
    HOME = "HOME"
    WORK = "WORK"
    OTHER = "OTHER"


class MatchStatus(StrEnum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CANCELLED = "CANCELLED"


class RideStatus(StrEnum):
    SCHEDULED = "SCHEDULED"
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class InstantBookingStatus(StrEnum):
    SEARCHING = "SEARCHING"
    MATCHED = "MATCHED"
    EXPIRED = "EXPIRED"
    CANCELLED = "CANCELLED"


class ReportCategory(StrEnum):
    HARASSMENT = "HARASSMENT"
    UNSAFE_DRIVING = "UNSAFE_DRIVING"
    NO_SHOW = "NO_SHOW"
    INAPPROPRIATE = "INAPPROPRIATE"
    OTHER = "OTHER"


class ReportStatus(StrEnum):
    OPEN = "OPEN"
    UNDER_REVIEW = "UNDER_REVIEW"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class DevicePlatform(StrEnum):
    IOS = "ios"
    ANDROID = "android"
    WEB = "web"


class OutboxStatus(StrEnum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    DEAD_LETTER = "dead_letter"
