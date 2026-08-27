"""Integration test stub: schedule create gates on vehicle, runs matching, deletes."""

import os

import pytest

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_INTEGRATION") != "1",
    reason="Integration tests require Postgres + Redis.",
)


@pytest.mark.integration
async def test_schedule_create_with_vehicle_gate() -> None:
    """TODO:
      1. Register two users (driver + rider). Verify both.
      2. Driver POSTs /api/schedules with role=DRIVER -> expect 412 vehicle_required.
      3. Driver PUTs /api/me/vehicle -> succeeds.
      4. Driver retries POST /api/schedules -> succeeds, version=1.
      5. Confirm an outbox row exists for Schedule.Created.
      6. Drive the worker once (or run dispatch_outbox in-process) so matching runs.
      7. Rider GET /api/matches sees the new match.
    """
    pytest.skip("scaffold — fill in once integration fixtures are wired")


@pytest.mark.integration
async def test_schedule_optimistic_concurrency() -> None:
    """PATCH with stale version should 409 + serverState."""
    pytest.skip("scaffold")
