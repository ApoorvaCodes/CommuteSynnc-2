"""enable postgis (idempotent safety net)

Revision ID: 0002_postgis
Revises: 0001_initial
Create Date: 2026-05-05

0001 already enabled postgis (Geography columns require it). This step is kept as a
no-op safety net per the plan's migration manifest, so re-running against an older DB
state still ends up with the extension installed.
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0002_postgis"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")


def downgrade() -> None:
    # Don't drop postgis — other migrations depend on it.
    pass
