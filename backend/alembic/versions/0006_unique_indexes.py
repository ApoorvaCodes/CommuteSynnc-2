"""unique indexes that the matching engine and rating writer rely on

Revision ID: 0006_unique
Revises: 0005_partition
Create Date: 2026-05-05

- rides.matches: dedupe symmetric matches via canonical schedule pair (mvp-fastapi.md §6.2/§8.5).
- rides.ratings: at most one rating per (ride, rater).
- identity.vehicles: at most one vehicle per user.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0006_unique"
down_revision: Union[str, None] = "0005_partition"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_index(
        "uq_matches_pair",
        "matches",
        ["tenant_id", "schedule_a_id", "schedule_b_id"],
        unique=True,
        schema="rides",
    )
    op.create_index(
        "uq_ratings_ride_rater",
        "ratings",
        ["ride_id", "rater_user_id"],
        unique=True,
        schema="rides",
    )
    op.create_index(
        "uq_vehicles_user",
        "vehicles",
        ["user_id"],
        unique=True,
        schema="identity",
    )


def downgrade() -> None:
    op.drop_index("uq_vehicles_user", table_name="vehicles", schema="identity")
    op.drop_index("uq_ratings_ride_rater", table_name="ratings", schema="rides")
    op.drop_index("uq_matches_pair", table_name="matches", schema="rides")
