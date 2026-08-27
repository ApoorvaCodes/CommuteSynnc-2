"""Integration test stub: Socket.IO connect + join_ride ACL + gap fill replay."""

import os

import pytest

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_INTEGRATION") != "1",
    reason="Integration tests require Postgres + Redis + the running app.",
)


@pytest.mark.integration
async def test_connect_rejects_without_token() -> None:
    """The connect handler returns False (which closes the socket) when no JWT."""
    pytest.skip("scaffold")


@pytest.mark.integration
async def test_join_ride_requires_membership() -> None:
    """A user who is neither driver nor rider receives {ok: false, code: forbidden}."""
    pytest.skip("scaffold")


@pytest.mark.integration
async def test_request_gap_fill_replays_buffered_points() -> None:
    """POST a batch of locations, then emit `request_gap_fill` from a fresh sid
    with lastSequence=0; verify each buffered point is delivered via location:update."""
    pytest.skip("scaffold")
