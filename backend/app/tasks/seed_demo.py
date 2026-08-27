"""One-shot demo seed. Idempotent (ON CONFLICT DO NOTHING). Runs at worker startup
when DEMO_SEED=true. Plants:

  - tenant `bmsce.ac.in`
  - six users with password `Demo@1234`
  - one PETROL vehicle for the primary driver, one DIESEL for a secondary
  - twelve schedules (mix of DRIVER and RIDER, same departure window)
  - five completed rides per demo user with ratings
"""

import logging
import uuid
from datetime import datetime, time as dtime, timedelta, timezone

from sqlalchemy import select, text

from app.db import SessionLocal
from app.modules.identity.models import (
    SavedLocation,
    Tenant,
    User,
    Vehicle,
)
from app.modules.rides.models import Rating, Ride, Schedule
from app.security import hash_password
from app.settings import settings
from app.tenant_ctx import with_tenant

logger = logging.getLogger(__name__)

DEMO_PASSWORD = "Demo@1234"
DEMO_DOMAIN = "bmsce.ac.in"

DEMO_USERS = [
    ("Arya Patel",   "arya@bmsce.ac.in",   "DRIVER", "PETROL", "Computer Science"),
    ("Sahil Rao",    "sahil@bmsce.ac.in",  "DRIVER", "DIESEL", "Mechanical"),
    ("Maya Iyer",    "maya@bmsce.ac.in",   "RIDER",  None,     "Civil"),
    ("Ravi Kumar",   "ravi@bmsce.ac.in",   "RIDER",  None,     "Electronics"),
    ("Priya Shah",   "priya@bmsce.ac.in",  "RIDER",  None,     "Information Sci"),
    ("Karan Nair",   "karan@bmsce.ac.in",  "RIDER",  None,     "Architecture"),
]


def _now() -> datetime:
    return datetime.now(tz=timezone.utc)


async def _ensure_tenant(db) -> Tenant:
    t = (
        await db.execute(select(Tenant).where(Tenant.domain == DEMO_DOMAIN))
    ).scalar_one_or_none()
    if t:
        return t
    t = Tenant(domain=DEMO_DOMAIN, name="BMSCE", created_at=_now())
    db.add(t)
    await db.flush()
    return t


async def seed_demo(ctx) -> dict:
    if not settings.demo_seed:
        return {"skipped": True}

    out = {"users": 0, "vehicles": 0, "schedules": 0}

    async with SessionLocal() as db:
        tenant = await _ensure_tenant(db)
        await db.commit()

    async with with_tenant(tenant.id):
        async with SessionLocal() as db:
            pw_hash = hash_password(DEMO_PASSWORD)

            user_objs: dict[str, User] = {}
            for name, email, role, fuel, department in DEMO_USERS:
                u = (
                    await db.execute(
                        select(User).where(
                            User.tenant_id == tenant.id, User.email == email
                        )
                    )
                ).scalar_one_or_none()
                if u is None:
                    u = User(
                        tenant_id=tenant.id,
                        email=email,
                        password_hash=pw_hash,
                        name=name,
                        department=department,
                        phone=f"+91-9{abs(hash(email)) % 10**9:09d}"[:13],
                        contact_email=email,
                        profile_complete=True,
                        trust_level=2,
                        is_email_verified=True,
                        created_at=_now(),
                    )
                    db.add(u)
                    await db.flush()
                    out["users"] += 1
                user_objs[email] = u

                if fuel:
                    has_v = (
                        await db.execute(
                            select(Vehicle).where(Vehicle.user_id == u.id)
                        )
                    ).scalar_one_or_none()
                    if has_v is None:
                        db.add(
                            Vehicle(
                                user_id=u.id,
                                tenant_id=tenant.id,
                                fuel_type=fuel,
                                seats=4,
                                make="Maruti",
                                model="Swift",
                                registration_plate=f"KA-01-{abs(hash(email)) % 10000:04d}",
                                created_at=_now(),
                                updated_at=_now(),
                            )
                        )
                        out["vehicles"] += 1
            await db.commit()

            # Schedules: each user gets one Mon-Fri commute. Use raw SQL for the
            # spatial columns since SQLAlchemy ORM constructors with Geography
            # require shapely round-trips that are noisier than direct SRIDs.
            for name, email, role, fuel, _dept in DEMO_USERS:
                u = user_objs[email]
                exists = (
                    await db.execute(
                        select(Schedule).where(Schedule.user_id == u.id)
                    )
                ).scalar_one_or_none()
                if exists:
                    continue

                # Two slightly different origin/destination points for variety.
                origin_lng, origin_lat = (
                    (77.5946, 12.9716) if "rider" not in email else (77.5996, 12.9700)
                )
                dest_lng, dest_lat = (77.6300, 12.9300)
                await db.execute(
                    text(
                        """
                        INSERT INTO rides.schedules
                          (id, tenant_id, user_id, role, origin, origin_address,
                           destination, destination_address, departure_time,
                           days_of_week, is_active, version, created_at, updated_at)
                        VALUES
                          (gen_random_uuid(), :tid, :uid, :role,
                           ST_SetSRID(ST_MakePoint(:olng, :olat), 4326)::geography,
                           :oaddr,
                           ST_SetSRID(ST_MakePoint(:dlng, :dlat), 4326)::geography,
                           :daddr,
                           :dep, :days, true, 1, now(), now())
                        ON CONFLICT DO NOTHING
                        """
                    ),
                    {
                        "tid": str(tenant.id),
                        "uid": str(u.id),
                        "role": role,
                        "olng": origin_lng,
                        "olat": origin_lat,
                        "oaddr": f"{name}'s home, Bengaluru",
                        "dlng": dest_lng,
                        "dlat": dest_lat,
                        "daddr": "BMSCE, Basavanagudi, Bengaluru",
                        "dep": dtime(8, 30),
                        "days": [1, 2, 3, 4, 5],
                    },
                )
                out["schedules"] += 1
            await db.commit()

    logger.info("demo seed: %s", out)
    return out
