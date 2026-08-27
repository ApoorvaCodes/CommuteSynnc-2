"""Nightly batch matching cron (02:00). Walks every active schedule across every
tenant. Uses `uq_matches_pair` for dedupe — only genuinely new pairs produce new rows.

RLS note: identity.tenants is NOT tenant-scoped (it is the tenant directory itself,
queried before any tenant context exists). Per-tenant iteration sets app.tenant_id
for every subsequent query so RLS stays in force across schedules/users/etc."""

import logging

from sqlalchemy import select

from app.db import SessionLocal
from app.modules.identity.models import Tenant
from app.modules.rides.matching import run_matching_for_schedule
from app.modules.rides.models import Schedule
from app.tenant_ctx import with_tenant

logger = logging.getLogger(__name__)


async def run_nightly_matching(ctx) -> int:
    total = 0

    # 1. List tenants (no RLS on identity.tenants).
    async with SessionLocal() as db:
        tenant_ids = (
            await db.execute(select(Tenant.id))
        ).scalars().all()

    # 2. For each tenant, set ContextVar then walk that tenant's active schedules.
    for tid in tenant_ids:
        async with with_tenant(tid):
            async with SessionLocal() as db:
                sched_ids = (
                    await db.execute(
                        select(Schedule.id).where(
                            Schedule.is_active.is_(True),
                            Schedule.deleted_at.is_(None),
                        )
                    )
                ).scalars().all()

            for sched_id in sched_ids:
                async with with_tenant(tid):
                    async with SessionLocal() as db:
                        try:
                            total += await run_matching_for_schedule(db, sched_id)
                        except Exception:
                            logger.exception(
                                "nightly matching failed for schedule %s", sched_id
                            )

    logger.info("nightly matching produced %s new matches", total)
    return total
