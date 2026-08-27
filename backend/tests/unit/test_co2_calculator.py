"""ADR-14 worked example. Plan §8.4 calls these three asserts out by name as
part of the Definition of Done."""

from app.modules.rides.co2 import co2_saved_g_per_person


def test_petrol_20km_3_occupants() -> None:
    # 20 km solo at 180 g/km = 3600 g. Carpool savings = 3600 * 2/3 = 2400 g/person.
    assert co2_saved_g_per_person(20, 3, "PETROL") == 2400


def test_electric_20km_3_occupants() -> None:
    # 20 km solo at 30 g/km = 600 g. Savings = 600 * 2/3 = 400 g/person.
    assert co2_saved_g_per_person(20, 3, "ELECTRIC") == 400


def test_solo_returns_zero() -> None:
    assert co2_saved_g_per_person(20, 1, "PETROL") == 0


def test_zero_distance_returns_zero() -> None:
    assert co2_saved_g_per_person(0, 4, "PETROL") == 0


def test_unknown_fuel_returns_zero() -> None:
    assert co2_saved_g_per_person(20, 3, "FUSION") == 0
