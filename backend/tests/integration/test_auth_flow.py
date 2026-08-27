"""Integration test stub: register -> verify -> login -> refresh.

Requires Postgres + Redis. Skipped unless RUN_INTEGRATION=1 is set so unit-only
runs stay green without a live stack.
"""

import os

import pytest

pytestmark = pytest.mark.skipif(
    os.getenv("RUN_INTEGRATION") != "1",
    reason="Integration tests require Postgres + Redis. Set RUN_INTEGRATION=1 to enable.",
)


@pytest.mark.integration
async def test_register_login_refresh_cycle() -> None:
    """TODO: drive the FastAPI app via httpx.AsyncClient.

    Plan:
      1. POST /auth/register with a fresh @bmsce.ac.in email.
      2. Pull the verification token from the DB (or Mailpit) and GET /auth/verify.
      3. POST /auth/login with deviceFingerprint, assert tokens + user fields.
      4. POST /auth/refresh and confirm the previous refresh token can no longer
         be used (single-use rotation).
    """
    pytest.skip("scaffold — fill in once a fixture spins up the app + DB")
