"""shared.outbox per CommuteSync.md §13.6

Revision ID: 0003_outbox
Revises: 0002_postgis
Create Date: 2026-05-05
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003_outbox"
down_revision: Union[str, None] = "0002_postgis"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "outbox",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("event_type", sa.String(128), nullable=False),
        sa.Column("payload", sa.dialects.postgresql.JSONB, nullable=False),
        sa.Column("module", sa.String(32), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'pending'")),
        sa.Column("processed_at", sa.DateTime(timezone=True)),
        sa.Column("next_retry_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text("now()")),
        sa.Column("retry_count", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("error", sa.String(1024)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text("now()")),
        schema="shared",
    )
    # Two partial indexes from §13.6: pending lookups + failed-row dashboards.
    op.execute(
        "CREATE INDEX ix_outbox_pending ON shared.outbox (next_retry_at) "
        "WHERE status = 'pending'"
    )
    op.execute(
        "CREATE INDEX ix_outbox_dead ON shared.outbox (created_at) "
        "WHERE status = 'dead_letter'"
    )
    op.create_index("ix_outbox_tenant", "outbox", ["tenant_id"], schema="shared")


def downgrade() -> None:
    op.drop_table("outbox", schema="shared")
