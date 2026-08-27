"""idempotency_key column + partial unique index on shared.outbox

Revision ID: 0007_outbox_idem
Revises: 0006_unique
Create Date: 2026-05-05

The middleware in app/idempotency.py uses Redis as the primary cache. When Redis is
unavailable, route handlers can fall back to looking up `shared.outbox` for an
existing event tagged with the same `(tenant_id, idempotency_key)` and short-circuit
with the persisted outcome. The partial unique index makes that lookup correct even
under concurrent retries.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0007_outbox_idem"
down_revision: Union[str, None] = "0006_unique"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "outbox",
        sa.Column("idempotency_key", sa.String(128)),
        schema="shared",
    )
    op.execute(
        "CREATE UNIQUE INDEX uq_outbox_tenant_idem "
        "ON shared.outbox (tenant_id, idempotency_key) "
        "WHERE idempotency_key IS NOT NULL"
    )


def downgrade() -> None:
    op.execute("DROP INDEX IF EXISTS shared.uq_outbox_tenant_idem")
    op.drop_column("outbox", "idempotency_key", schema="shared")
