from sqlalchemy import event
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.settings import settings
from app.tenant_ctx import current_tenant_id


class Base(DeclarativeBase):
    pass


engine = create_async_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=20,
    max_overflow=10,
    pool_recycle=300,
)

SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


# Per-transaction RLS hook. Postgres rejects bind parameters on SET / SET LOCAL
# (those statements are not planned), so use `set_config(name, value, is_local)`
# which IS a normal function call.
#
# `tid` is always a UUID we generate and cast to str — no injection surface even
# if inlined. Inlining sidesteps the asyncpg vs psycopg2 paramstyle disagreement
# (asyncpg uses $1, psycopg2 uses %s; exec_driver_sql passes through to the DBAPI).
@event.listens_for(engine.sync_engine, "begin")
def _set_tenant(conn):
    tid = current_tenant_id()
    if tid is not None:
        conn.exec_driver_sql(
            f"SELECT set_config('app.tenant_id', '{tid}', true)"
        )


async def dispose_engine() -> None:
    await engine.dispose()
