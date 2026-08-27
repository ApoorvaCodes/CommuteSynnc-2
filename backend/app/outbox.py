"""Transactional outbox writer. The matching `INSERT` runs in the same SQLAlchemy
unit-of-work as the domain change so commit/rollback is atomic.

Schema lives in `shared.outbox` (created in migration 0003 + 0007)."""

import json
import uuid
from typing import Any

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


def _module_for(event_type: str) -> str:
    # "Schedule.Created" -> "schedule"; module is used to filter dispatcher logs.
    return event_type.split(".", 1)[0].lower()


async def write_outbox(
    db: AsyncSession,
    event_type: str,
    *,
    tenant_id: uuid.UUID,
    idempotency_key: str | None = None,
    **payload: Any,
) -> None:
    await db.execute(
        text(
            """
            INSERT INTO shared.outbox
              (id, event_type, payload, module, tenant_id,
               status, next_retry_at, retry_count, idempotency_key, created_at)
            VALUES
              (gen_random_uuid(), :et, CAST(:pl AS jsonb), :mod, :tid,
               'pending', now(), 0, :ikey, now())
            """
        ),
        {
            "et": event_type,
            "pl": json.dumps(payload, default=str),
            "mod": _module_for(event_type),
            "tid": str(tenant_id),
            "ikey": idempotency_key,
        },
    )
    # Wake the in-process LISTEN/NOTIFY consumer (app/tasks/outbox_dispatcher).
    # Postgres queues NOTIFY messages until COMMIT, so listeners only receive the
    # wake-up after the row is durably visible — no race.
    await db.execute(text("NOTIFY outbox_new"))
