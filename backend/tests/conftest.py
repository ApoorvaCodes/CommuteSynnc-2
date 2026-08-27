"""Pytest config + shared fixtures.

Unit tests are pure-Python: they don't need a DB, Redis, or HTTP transport.
Integration tests do — they require Postgres+PostGIS and Redis running locally
(see backend/docker/docker-compose.local.yml). Mark integration tests with
`@pytest.mark.integration` so unit-only runs can skip them.
"""

import os

import pytest


def _set_default_env() -> None:
    # Provide a working JWT key for unit tests so app.security imports cleanly.
    os.environ.setdefault(
        "JWT_SIGNING_KEY_B64",
        "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=",  # 32 bytes
    )
    os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://t:t@localhost:5432/t")
    os.environ.setdefault("REDIS_URL", "redis://localhost:6379/15")
    os.environ.setdefault("PUBLIC_APP_URL", "http://localhost:5000")


_set_default_env()


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line(
        "markers", "integration: tests that require Postgres + Redis + the running app"
    )
