"""ADR-14 CO2 calculator. Per-person grams saved when carpooling at given occupancy
versus everyone driving solo in vehicles of the same fuel type."""

EMISSION_FACTORS_G_PER_KM: dict[str, int] = {
    "PETROL": 180,
    "DIESEL": 200,
    "CNG": 130,
    "HYBRID": 110,
    "ELECTRIC": 30,
}


def co2_saved_g_per_person(distance_km: float, occupancy: int, fuel: str) -> int:
    if occupancy < 2 or distance_km <= 0:
        return 0
    f = EMISSION_FACTORS_G_PER_KM.get(fuel)
    if f is None:
        return 0
    solo = distance_km * f
    return round(solo * (occupancy - 1) / occupancy)
