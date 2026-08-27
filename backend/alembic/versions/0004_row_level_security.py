"""enable RLS on every tenant-scoped table

Revision ID: 0004_rls
Revises: 0003_outbox
Create Date: 2026-05-05

The policy reads `current_setting('app.tenant_id')::uuid` which is set by the engine
`begin` listener at the start of every transaction. Without that GUC, the cast fails
and the policy returns no rows (which is what we want for unauthenticated paths).
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0004_rls"
down_revision: Union[str, None] = "0003_outbox"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TENANT_TABLES = [
    ("identity", "users"),
    ("identity", "vehicles"),
    ("identity", "saved_locations"),
    ("identity", "refresh_tokens"),
    ("identity", "email_verifications"),
    ("identity", "devices"),
    ("rides", "schedules"),
    ("rides", "matches"),
    ("rides", "rides"),
    ("rides", "instant_bookings"),
    ("rides", "ratings"),
    ("platform", "notifications"),
    ("platform", "reports"),
    ("platform", "analytics_events"),
    ("shared", "outbox"),
]


def upgrade() -> None:
    for schema, table in TENANT_TABLES:
        fq = f'"{schema}"."{table}"'
        op.execute(f"ALTER TABLE {fq} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE {fq} FORCE ROW LEVEL SECURITY")
        op.execute(
            f"""
            CREATE POLICY tenant_isolation ON {fq}
            USING (
                tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
            )
            WITH CHECK (
                tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
            )
            """
        )


def downgrade() -> None:
    for schema, table in TENANT_TABLES:
        fq = f'"{schema}"."{table}"'
        op.execute(f"DROP POLICY IF EXISTS tenant_isolation ON {fq}")
        op.execute(f"ALTER TABLE {fq} DISABLE ROW LEVEL SECURITY")
