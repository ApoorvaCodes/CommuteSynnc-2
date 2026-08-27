"""Nightly cleanup cron (03:00):

1. Refresh `users.driver_rating_avg` and `users.rider_rating_avg` from `rides.ratings`
   so the matching trust-signal sub-score reads up-to-date averages.
2. Garbage-collect expired email_verifications (consumed_at IS NOT NULL OR expires_at < now()).
3. Garbage-collect refresh tokens past expiry."""

import logging

from sqlalchemy import select, text

from app.db import SessionLocal
from app.modules.identity.models import Tenant
from app.tenant_ctx import with_tenant

logger = logging.getLogger(__name__)


async def run_nightly_cleanup(ctx) -> dict:
    out = {"tenants": 0, "ev_deleted": 0, "rt_deleted": 0}

    async with SessionLocal() as db:
        tenant_ids = (await db.execute(select(Tenant.id))).scalars().all()

    for tid in tenant_ids:
        async with with_tenant(tid):
            async with SessionLocal() as db:
                # 1. Driver rating average: rate-when-driver = rater is rider in the ride.
                await db.execute(
                    text(
                        """
                        UPDATE identity.users u
                        SET driver_rating_avg = sub.avg_stars
                        FROM (
                            SELECT r.driver_user_id AS uid, AVG(rt.stars)::float AS avg_stars
                            FROM rides.ratings rt
                            JOIN rides.rides r ON r.id = rt.ride_id
                            WHERE rt.ratee_user_id = r.driver_user_id
                            GROUP BY r.driver_user_id
                        ) sub
                        WHERE u.id = sub.uid
                        """
                    )
                )
                # 2. Rider rating average.
                await db.execute(
                    text(
                        """
                        UPDATE identity.users u
                        SET rider_rating_avg = sub.avg_stars
                        FROM (
                            SELECT r.rider_user_id AS uid, AVG(rt.stars)::float AS avg_stars
                            FROM rides.ratings rt
                            JOIN rides.rides r ON r.id = rt.ride_id
                            WHERE rt.ratee_user_id = r.rider_user_id
                            GROUP BY r.rider_user_id
                        ) sub
                        WHERE u.id = sub.uid
                        """
                    )
                )

                # 3. Garbage-collect spent verifications + expired refresh tokens.
                ev = await db.execute(
                    text(
                        "DELETE FROM identity.email_verifications "
                        "WHERE consumed_at IS NOT NULL OR expires_at < now() - interval '7 days'"
                    )
                )
                rt = await db.execute(
                    text(
                        "DELETE FROM identity.refresh_tokens "
                        "WHERE expires_at < now() OR revoked_at IS NOT NULL"
                    )
                )
                await db.commit()

                out["ev_deleted"] += ev.rowcount or 0
                out["rt_deleted"] += rt.rowcount or 0
        out["tenants"] += 1

    logger.info("nightly cleanup: %s", out)
    return out
