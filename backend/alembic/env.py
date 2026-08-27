"""Alembic env. The plan migrations are hand-written DDL (not autogen-driven), so we
import the model modules to seed Base.metadata for any future autogen runs but the
existing 0001-0007 don't depend on it."""

import asyncio

from alembic import context
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.db import Base  # noqa: F401
from app.settings import settings

# Touch model modules so future autogen sees them. Imports are guarded with try/except
# because Phase 1 ships before the model files exist.
try:
    import app.modules.identity.models  # noqa: F401
except Exception:
    pass
try:
    import app.modules.rides.models  # noqa: F401
except Exception:
    pass
try:
    import app.modules.platform.models  # noqa: F401
except Exception:
    pass

config = context.config
# Offline mode uses psycopg2 (sync); online uses asyncpg.
config.set_main_option(
    "sqlalchemy.url",
    settings.database_url.replace("+asyncpg", "+psycopg2"),
)
target_metadata = Base.metadata


def run_migrations_offline() -> None:
    context.configure(
        url=config.get_main_option("sqlalchemy.url"),
        target_metadata=target_metadata,
        literal_binds=True,
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata)
    with context.begin_transaction():
        context.run_migrations()


async def run_migrations_online_async() -> None:
    connectable = async_engine_from_config(
        {"sqlalchemy.url": settings.database_url},
        prefix="sqlalchemy.",
        future=True,
    )
    async with connectable.connect() as conn:
        await conn.run_sync(do_run_migrations)
    await connectable.dispose()


if context.is_offline_mode():
    run_migrations_offline()
else:
    asyncio.run(run_migrations_online_async())
