"""Pure-function tests for the matching scoring helpers. The DB-bearing engine
in matching.py is exercised in integration/test_match_confirm_idempotency.py."""

from datetime import time

from app.modules.rides.matching_utils import (
    DOW_INT_TO_NAME,
    DOW_NAME_TO_INT,
    abs_minutes,
    canonical_order,
    haversine_km,
    score_pair,
)


def test_canonical_order_is_stable() -> None:
    a, b = canonical_order("zeta", "alpha")
    assert (a, b) == ("alpha", "zeta")
    a, b = canonical_order("alpha", "zeta")
    assert (a, b) == ("alpha", "zeta")


def test_haversine_known_distance() -> None:
    # BMSCE -> Banashankari Metro: ~1.5-2 km depending on coordinate precision.
    d = haversine_km(12.9411, 77.5657, 12.9259, 77.5468)
    assert 1.5 < d < 3.5


def test_abs_minutes_wraparound() -> None:
    # 23:55 to 00:05 should be 10 minutes apart, not 23h55m.
    assert abs_minutes(time(23, 55), time(0, 5)) == 10


def test_score_pair_high_proximity() -> None:
    s = score_pair(
        a_origin_lat=12.9411,
        a_origin_lon=77.5657,
        b_origin_lat=12.9412,
        b_origin_lon=77.5658,
        a_dest_lat=12.9259,
        a_dest_lon=77.5468,
        b_dest_lat=12.9260,
        b_dest_lon=77.5469,
        a_time=time(8, 30),
        b_time=time(8, 32),
        b_driver_rating=4.5,
    )
    assert s > 0.85


def test_score_pair_low_proximity() -> None:
    s = score_pair(
        a_origin_lat=12.9411,
        a_origin_lon=77.5657,
        b_origin_lat=13.0500,
        b_origin_lon=77.6500,
        a_dest_lat=12.9259,
        a_dest_lon=77.5468,
        b_dest_lat=13.0500,
        b_dest_lon=77.6500,
        a_time=time(8, 30),
        b_time=time(9, 30),
        b_driver_rating=None,
    )
    assert s < 0.5  # below MIN_SCORE; matching engine drops these


def test_dow_round_trip() -> None:
    for name, i in DOW_NAME_TO_INT.items():
        assert DOW_INT_TO_NAME[i] == name
