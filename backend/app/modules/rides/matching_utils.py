"""Utilities used by the matching engine. Pure functions kept separate from the
SQL-bearing matching.py so unit tests can exercise scoring without a DB."""

import math
import uuid
from datetime import time as dtime
from typing import Any

from sqlalchemy import func


def canonical_order(a, b):
    """Stable ordering for (user_a, user_b) and (schedule_a, schedule_b) pairs so
    the unique index dedupes regardless of which side initiated the match."""
    return (a, b) if str(a) <= str(b) else (b, a)


def time_within(col, target: dtime, *, minutes: int):
    """SQL fragment: abs(col - target) <= minutes, wrapping around midnight."""
    delta = func.abs(func.extract("epoch", col) - func.extract("epoch", target))
    return func.least(delta, 86_400 - delta) <= minutes * 60


def day_overlap(col_array, target_array):
    """Postgres int[] && int[] (array-overlap) — true iff the two days_of_week
    arrays share at least one weekday."""
    return col_array.op("&&")(target_array)


# ---------- pure scoring helpers (used by score_pair) ----------

def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def abs_minutes(t1: dtime, t2: dtime) -> float:
    s1 = t1.hour * 60 + t1.minute
    s2 = t2.hour * 60 + t2.minute
    d = abs(s1 - s2)
    return min(d, 24 * 60 - d)


def score_pair(
    *,
    a_origin_lat: float,
    a_origin_lon: float,
    b_origin_lat: float,
    b_origin_lon: float,
    a_dest_lat: float,
    a_dest_lon: float,
    b_dest_lat: float,
    b_dest_lon: float,
    a_time: dtime,
    b_time: dtime,
    b_driver_rating: float | None,
) -> float:
    """Per ADR-3 weights: proximity 40 / route 30 / time 20 / trust 10."""
    proximity = max(0.0, 1.0 - haversine_km(a_origin_lat, a_origin_lon, b_origin_lat, b_origin_lon) / 5.0)
    # route overlap: cheap proxy = how close the destinations are.
    route = max(0.0, 1.0 - haversine_km(a_dest_lat, a_dest_lon, b_dest_lat, b_dest_lon) / 5.0)
    timefit = max(0.0, 1.0 - abs_minutes(a_time, b_time) / 15.0)
    trust = (b_driver_rating if b_driver_rating is not None else 3.0) / 5.0
    return 0.40 * proximity + 0.30 * route + 0.20 * timefit + 0.10 * trust


# ---------- DOW translation ----------

DOW_NAME_TO_INT: dict[str, int] = {
    "MON": 1, "TUE": 2, "WED": 3, "THU": 4, "FRI": 5, "SAT": 6, "SUN": 7,
}
DOW_INT_TO_NAME: dict[int, str] = {v: k for k, v in DOW_NAME_TO_INT.items()}
