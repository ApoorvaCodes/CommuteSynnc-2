"""Outbox dispatcher.

Drives in two modes:

  1. Event-driven via Postgres `LISTEN outbox_new`. The writer in `app/outbox.py`
     fires `NOTIFY outbox_new` after every INSERT, so a listener attached inside the
     FastAPI process gets a wake-up the instant the row commits. Sub-second latency,
     zero polling, no separate worker process.

  2. Safety-net poll every 30s. Catches NOTIFYs that were missed during a process
     restart in flight and runs an instant-booking expiry sweep (replaces the arq
     deferred job from the previous architecture).

Single-process exclusion is enforced via `pg_try_advisory_lock` so multiple uvicorn
workers do not race on the same outbox rows.

Failure handling: same as before — `FOR UPDATE SKIP LOCKED`, mark processing,
dispatch, mark completed; exponential backoff up to 5 attempts before dead_letter.
"""

import asyncio
import logging
import uuid

import asyncpg
from sqlalchemy import text

from app.db import SessionLocal
from app.events import dispatch
from app.settings import settings
from app.tenant_ctx import with_tenant

logger = logging.getLogger(__name__)

BATCH = 50
MAX_RETRIES = 5

# Arbitrary 64-bit constant; must agree across processes that should mutually exclude.
_LISTENER_LOCK_KEY = 0x4F5554424F5800  # ASCII "OUTBOX\0" padded
_SAFETY_POLL_SECONDS = 30


async def dispatch_outbox(ctx) -> int:
    # 1. Reserve a batch.
    rows: list = []
    async with SessionLocal() as db:
        result = await db.execute(
            text(
                """
                SELECT id, event_type, payload, retry_count, tenant_id
                FROM shared.outbox
                WHERE status = 'pending' AND next_retry_at <= now()
                ORDER BY created_at ASC
                LIMIT :n
                FOR UPDATE SKIP LOCKED
                """
            ),
            {"n": BATCH},
        )
        rows = list(result.mappings().all())
        if not rows:
            return 0
        for row in rows:
            await db.execute(
                text("UPDATE shared.outbox SET status='processing' WHERE id=:id"),
                {"id": row["id"]},
            )
        await db.commit()

    # 2. Dispatch each row.
    processed = 0
    for row in rows:
        tenant_id = row["tenant_id"]
        event_type = row["event_type"]
        payload = row["payload"] or {}
        # Ensure tenant_id on payload so handlers don't have to dig it out of context.
        payload.setdefault("tenant_id", str(tenant_id))
        try:
            async with with_tenant(uuid.UUID(str(tenant_id))):
                await dispatch(event_type, payload)
            async with SessionLocal() as db:
                await db.execute(
                    text(
                        "UPDATE shared.outbox SET status='completed', processed_at=now() "
                        "WHERE id=:id"
                    ),
                    {"id": row["id"]},
                )
                await db.commit()
            processed += 1
        except Exception as e:
            logger.exception("outbox handler failed: %s", event_type)
            async with SessionLocal() as db:
                if row["retry_count"] + 1 >= MAX_RETRIES:
                    await db.execute(
                        text(
                            "UPDATE shared.outbox SET status='dead_letter', error=:err "
                            "WHERE id=:id"
                        ),
                        {"id": row["id"], "err": str(e)[:1024]},
                    )
                else:
                    delay = pow(2, row["retry_count"]) * 5
                    await db.execute(
                        text(
                            """
                            UPDATE shared.outbox
                            SET status='pending',
                                retry_count = retry_count + 1,
                                next_retry_at = now() + (interval '1 second' * :d),
                                error = :err
                            WHERE id = :id
                            """
                        ),
                        {"id": row["id"], "d": delay, "err": str(e)[:1024]},
                    )
                await db.commit()

    return processed


# --------------------------------------------------------------------------------
# In-process LISTEN/NOTIFY consumer + safety poll
# --------------------------------------------------------------------------------


def _asyncpg_dsn() -> str:
    """SQLAlchemy DSN format: `postgresql+asyncpg://...`. asyncpg.connect wants the
    plain `postgresql://...` form."""
    return settings.database_url.replace("+asyncpg", "")


async def _expire_searching_instant_bookings() -> int:
    """Replaces the arq deferred `expire_instant_booking` job. SQL-only sweep that
    flips SEARCHING -> EXPIRED for any booking past its expires_at, and writes a
    `InstantBooking.Expired` outbox event so the notification handler fans out.

    Loses sub-30-second precision relative to the per-booking deferred job, which
    is fine for a 5-minute SLA."""
    sql = text(
        """
        WITH expired AS (
            UPDATE rides.instant_bookings
            SET status = 'EXPIRED', version = version + 1, updated_at = now()
            WHERE status = 'SEARCHING' AND expires_at < now()
            RETURNING id, tenant_id, user_id
        )
        INSERT INTO shared.outbox
            (id, event_type, payload, module, tenant_id,
             status, next_retry_at, retry_count, idempotency_key, created_at)
        SELECT gen_random_uuid(),
               'InstantBooking.Expired',
               jsonb_build_object('booking_id', id::text, 'user_id', user_id::text),
               'instantbooking',
               tenant_id,
               'pending',
               now(), 0, NULL, now()
        FROM expired
        RETURNING 1
        """
    )
    async with SessionLocal() as db:
        result = await db.execute(sql)
        rowcount = result.rowcount or 0
        if rowcount > 0:
            # Wake the listener so the InstantBooking.Expired events dispatch
            # immediately rather than waiting for the next safety tick.
            await db.execute(text("NOTIFY outbox_new"))
        await db.commit()
    return rowcount


async def _try_acquire_listener_lock(conn: asyncpg.Connection) -> bool:
    """Session-level advisory lock. Held for the lifetime of `conn`; released
    automatically when the connection closes."""
    return bool(await conn.fetchval("SELECT pg_try_advisory_lock($1)", _LISTENER_LOCK_KEY))


async def _outbox_listener(stop: asyncio.Event) -> None:
    """Hold `LISTEN outbox_new` on a dedicated asyncpg connection. On every NOTIFY,
    spawn a non-blocking dispatch pass.

    Only one process per cluster holds the listener via pg_try_advisory_lock; the
    rest fall through to safety-poll mode (still correct, just slightly delayed)."""
    while not stop.is_set():
        try:
            conn = await asyncpg.connect(_asyncpg_dsn())
        except Exception as e:
            logger.warning("outbox listener: connect failed (%s); retrying in 5s", e)
            try:
                await asyncio.wait_for(stop.wait(), timeout=5)
            except asyncio.TimeoutError:
                pass
            continue

        try:
            if not await _try_acquire_listener_lock(conn):
                # Another process is the active listener. Hold this connection
                # without listening; recheck periodically so failover is automatic.
                logger.info("outbox listener: lock held elsewhere, standing by")
                while not stop.is_set():
                    try:
                        await asyncio.wait_for(stop.wait(), timeout=15)
                    except asyncio.TimeoutError:
                        if await _try_acquire_listener_lock(conn):
                            break  # we won the lock; break inner loop to attach listener
                if stop.is_set():
                    return

            def _on_notify(_conn, _pid, _channel, _payload) -> None:
                asyncio.create_task(_safe_dispatch())

            await conn.add_listener("outbox_new", _on_notify)
            logger.info("outbox listener: attached LISTEN outbox_new")

            # Run one immediate dispatch to drain anything that landed before we
            # started listening.
            await _safe_dispatch()

            # Park here until stop fires or the connection drops.
            await stop.wait()
            return
        except Exception as e:
            logger.warning("outbox listener: error (%s); reconnecting in 5s", e)
        finally:
            try:
                await conn.close()
            except Exception:
                pass
        try:
            await asyncio.wait_for(stop.wait(), timeout=5)
        except asyncio.TimeoutError:
            pass


async def _safe_dispatch() -> None:
    try:
        await dispatch_outbox(None)
    except Exception:
        logger.exception("outbox dispatch pass failed")


async def _outbox_safety_poll(stop: asyncio.Event) -> None:
    """Backstop loop. Runs `dispatch_outbox` and the instant-booking expiry sweep
    on a slow cadence so a missed NOTIFY (process restart in flight) eventually
    catches up. The cost of this poll is one indexed query every 30s — negligible."""
    while not stop.is_set():
        try:
            await dispatch_outbox(None)
        except Exception:
            logger.exception("safety poll: dispatch pass failed")
        try:
            await _expire_searching_instant_bookings()
        except Exception:
            logger.exception("safety poll: expiry sweep failed")
        try:
            await asyncio.wait_for(stop.wait(), timeout=_SAFETY_POLL_SECONDS)
        except asyncio.TimeoutError:
            pass
