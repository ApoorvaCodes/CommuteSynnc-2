"""Matching engine. Driven by Schedule.Created events from the outbox dispatcher
(see handlers.py) and by the nightly batch cron (Phase 4 task `matching_batch`)."""

import uuid

from geoalchemy2.functions import ST_DWithin
from geoalchemy2.shape import to_shape
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.policies import MATCH_RADIUS_METERS, MATCH_TIME_WINDOW_MINUTES
from app.modules.identity.models import User
from app.modules.rides.matching_utils import (
    canonical_order,
    day_overlap,
    score_pair,
    time_within,
)
from app.modules.rides.models import Match, Schedule
from app.outbox import write_outbox

MIN_SCORE = 0.5


async def run_matching_for_schedule(db: AsyncSession, schedule_id: uuid.UUID) -> int:
    sched = await db.get(Schedule, schedule_id)
    if sched is None or not sched.is_active or sched.deleted_at is not None:
        return 0

    candidates = (
        await db.execute(
            select(Schedule).where(
                Schedule.tenant_id == sched.tenant_id,
                Schedule.id != sched.id,
                Schedule.role == ("RIDER" if sched.role == "DRIVER" else "DRIVER"),
                Schedule.is_active.is_(True),
                Schedule.deleted_at.is_(None),
                ST_DWithin(Schedule.origin, sched.origin, MATCH_RADIUS_METERS),
                time_within(
                    Schedule.departure_time,
                    sched.departure_time,
                    minutes=MATCH_TIME_WINDOW_MINUTES,
                ),
                day_overlap(Schedule.days_of_week, sched.days_of_week),
            )
        )
    ).scalars().all()

    s_origin = to_shape(sched.origin)
    s_dest = to_shape(sched.destination)
    created = 0

    for cand in candidates:
        c_origin = to_shape(cand.origin)
        c_dest = to_shape(cand.destination)
        cand_user = await db.get(User, cand.user_id)
        b_rating = cand_user.driver_rating_avg if cand_user else None

        score = score_pair(
            a_origin_lat=s_origin.y,
            a_origin_lon=s_origin.x,
            b_origin_lat=c_origin.y,
            b_origin_lon=c_origin.x,
            a_dest_lat=s_dest.y,
            a_dest_lon=s_dest.x,
            b_dest_lat=c_dest.y,
            b_dest_lon=c_dest.x,
            a_time=sched.departure_time,
            b_time=cand.departure_time,
            b_driver_rating=b_rating,
        )
        if score < MIN_SCORE:
            continue

        ua, ub = canonical_order(sched.user_id, cand.user_id)
        sa, sb = canonical_order(sched.id, cand.id)

        m = Match(
            tenant_id=sched.tenant_id,
            schedule_a_id=sa,
            schedule_b_id=sb,
            user_a_id=ua,
            user_b_id=ub,
            score=score,
            status="PENDING",
            version=1,
            created_at=__import_now(),
            updated_at=__import_now(),
        )
        db.add(m)
        try:
            await db.flush()
        except IntegrityError:
            # Symmetric pair already exists — uq_matches_pair (migration 0006).
            await db.rollback()
            continue

        await write_outbox(
            db,
            "Match.Found",
            tenant_id=sched.tenant_id,
            match_id=str(m.id),
            user_a_id=str(ua),
            user_b_id=str(ub),
        )
        await db.commit()
        created += 1

    return created


def __import_now():
    # Defer datetime import so unit tests of matching_utils don't pull SQLAlchemy.
    from datetime import datetime, timezone

    return datetime.now(tz=timezone.utc)
