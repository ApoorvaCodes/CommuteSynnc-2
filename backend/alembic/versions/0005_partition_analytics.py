"""convert platform.analytics_events to range-partitioned by month

Revision ID: 0005_partition
Revises: 0004_rls
Create Date: 2026-05-05

Postgres doesn't support converting a regular table to partitioned in place. Since
the table is fresh on first deploy, we drop and recreate as partitioned, then create
the next three monthly partitions plus a default catch-all.
"""

from datetime import date, timedelta
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005_partition"
down_revision: Union[str, None] = "0004_rls"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _month_floor(d: date) -> date:
    return d.replace(day=1)


def _next_month(d: date) -> date:
    if d.month == 12:
        return date(d.year + 1, 1, 1)
    return date(d.year, d.month + 1, 1)


def upgrade() -> None:
    op.execute("DROP TABLE IF EXISTS platform.analytics_events CASCADE")

    op.execute(
        """
        CREATE TABLE platform.analytics_events (
            id uuid NOT NULL DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            user_id uuid,
            event_type varchar(64) NOT NULL,
            payload jsonb NOT NULL DEFAULT '{}'::jsonb,
            occurred_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (id, occurred_at)
        ) PARTITION BY RANGE (occurred_at)
        """
    )
    op.execute(
        "CREATE INDEX ix_analytics_tenant ON platform.analytics_events (tenant_id)"
    )

    # Re-enable RLS for the new parent (DROP TABLE removed the policy from 0004).
    op.execute("ALTER TABLE platform.analytics_events ENABLE ROW LEVEL SECURITY")
    op.execute("ALTER TABLE platform.analytics_events FORCE ROW LEVEL SECURITY")
    op.execute(
        """
        CREATE POLICY tenant_isolation ON platform.analytics_events
        USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
        WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
        """
    )

    # Create three monthly partitions starting at the current month.
    today = date.today()
    start = _month_floor(today)
    for _ in range(3):
        end = _next_month(start)
        name = f"analytics_events_{start.strftime('%Y_%m')}"
        op.execute(
            f"""
            CREATE TABLE platform.{name}
            PARTITION OF platform.analytics_events
            FOR VALUES FROM ('{start.isoformat()}') TO ('{end.isoformat()}')
            """
        )
        start = end

    # Default partition catches anything outside the explicit ranges (late events,
    # backfills) so inserts never fail.
    op.execute(
        "CREATE TABLE platform.analytics_events_default "
        "PARTITION OF platform.analytics_events DEFAULT"
    )


def downgrade() -> None:
    op.execute("DROP TABLE IF EXISTS platform.analytics_events CASCADE")
    op.execute(
        """
        CREATE TABLE platform.analytics_events (
            id uuid NOT NULL DEFAULT gen_random_uuid(),
            tenant_id uuid NOT NULL,
            user_id uuid,
            event_type varchar(64) NOT NULL,
            payload jsonb NOT NULL DEFAULT '{}'::jsonb,
            occurred_at timestamptz NOT NULL DEFAULT now(),
            PRIMARY KEY (id, occurred_at)
        )
        """
    )
    op.execute(
        "CREATE INDEX ix_analytics_tenant ON platform.analytics_events (tenant_id)"
    )
