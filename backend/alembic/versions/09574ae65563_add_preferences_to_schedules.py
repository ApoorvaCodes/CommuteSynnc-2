"""Add preferences to schedules

Revision ID: 09574ae65563
Revises: 0007_outbox_idem
Create Date: 2026-05-05 20:20:47.113913

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '09574ae65563'
down_revision: Union[str, None] = '0007_outbox_idem'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('schedules', sa.Column('preferences', postgresql.JSONB(astext_type=sa.Text()), nullable=True), schema='rides')


def downgrade() -> None:
    op.drop_column('schedules', 'preferences', schema='rides')
