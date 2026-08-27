"""Outbox event handlers for the rides module. Registered at import time via @on(...).
The arq worker imports this module at boot so the registry is populated before the
outbox dispatcher runs."""

import uuid

from app.db import SessionLocal
from app.events import on
from app.modules.rides.matching import run_matching_for_schedule
from app.tenant_ctx import with_tenant


@on("Schedule.Created")
async def _on_schedule_created(payload: dict) -> None:
    tenant_id = uuid.UUID(payload["tenant_id"]) if "tenant_id" in payload else None
    schedule_id = uuid.UUID(payload["schedule_id"])
    async with with_tenant(tenant_id):
        async with SessionLocal() as db:
            await run_matching_for_schedule(db, schedule_id)


@on("Schedule.Updated")
async def _on_schedule_updated(payload: dict) -> None:
    # Same matching pass — server-side filter is idempotent thanks to uq_matches_pair.
    tenant_id = uuid.UUID(payload["tenant_id"]) if "tenant_id" in payload else None
    schedule_id = uuid.UUID(payload["schedule_id"])
    async with with_tenant(tenant_id):
        async with SessionLocal() as db:
            await run_matching_for_schedule(db, schedule_id)
