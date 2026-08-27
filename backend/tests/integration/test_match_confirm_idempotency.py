"""Integration test stub: idempotency on match confirm.

The Definition of Done line: "All write endpoints accept and honor Idempotency-Key;
replaying the same key returns the same response body." This is the canonical case.
"""

import os

import pytest

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_INTEGRATION") != "1",
    reason="Integration tests require Postgres + Redis.",
)


@pytest.mark.integration
async def test_confirm_match_replay_returns_identical_body() -> None:
    """TODO:
      1. Set up a PENDING match between two users.
      2. POST /api/matches/{id}/confirm with version=1, Idempotency-Key=X -> 200.
      3. Capture body.
      4. Replay the same request with the same key -> 200, body should match byte-for-byte.
      5. Replay with a DIFFERENT user's bearer (same key) -> must NOT see the first
         requester's body (cache key is tenant+user+key scoped).
    """
    pytest.skip("scaffold")
