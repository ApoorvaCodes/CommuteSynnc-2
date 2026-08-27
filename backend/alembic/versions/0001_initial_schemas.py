"""initial schemas, extensions, and tables

Revision ID: 0001_initial
Revises:
Create Date: 2026-05-05

Creates the four logical schemas (identity, rides, platform, shared), enables required
extensions (pgcrypto for gen_random_uuid, postgis for Geography columns), and creates
every domain table with its indexes. RLS policies are added in 0004; outbox in 0003.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography

revision: str = "0001_initial"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ---------- Extensions ----------
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")

    # ---------- Schemas ----------
    op.execute("CREATE SCHEMA IF NOT EXISTS identity")
    op.execute("CREATE SCHEMA IF NOT EXISTS rides")
    op.execute("CREATE SCHEMA IF NOT EXISTS platform")
    op.execute("CREATE SCHEMA IF NOT EXISTS shared")

    # ---------- identity.tenants ----------
    op.create_table(
        "tenants",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("domain", sa.String(128), nullable=False, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False,
                  server_default=sa.text("now()")),
        schema="identity",
    )
    op.create_index("ix_tenants_domain", "tenants", ["domain"], schema="identity", unique=True)

    # ---------- identity.users ----------
    op.create_table(
        "users",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.tenants.id", ondelete="CASCADE"), nullable=False),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("password_hash", sa.String(60), nullable=False),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("department", sa.String(128)),
        sa.Column("year", sa.String(16)),
        sa.Column("phone", sa.String(32)),
        sa.Column("contact_email", sa.String(254)),
        sa.Column("profile_complete", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("trust_level", sa.Integer, nullable=False, server_default=sa.text("0")),
        sa.Column("driver_verified", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("driver_rating_avg", sa.Float),
        sa.Column("rider_rating_avg", sa.Float),
        sa.Column("is_email_verified", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("is_suspended_until", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("tenant_id", "email", name="uq_users_tenant_email"),
        schema="identity",
    )
    op.create_index("ix_users_tenant", "users", ["tenant_id"], schema="identity")

    # ---------- identity.vehicles ----------
    op.create_table(
        "vehicles",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("fuel_type", sa.String(16), nullable=False),
        sa.Column("make", sa.String(64)),
        sa.Column("model", sa.String(64)),
        sa.Column("registration_plate", sa.String(32)),
        sa.Column("seats", sa.Integer, nullable=False, server_default=sa.text("4")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="identity",
    )
    op.create_index("ix_vehicles_tenant", "vehicles", ["tenant_id"], schema="identity")
    # `unique(user_id)` lives in 0006 per the plan's migration manifest.

    # ---------- identity.saved_locations ----------
    op.create_table(
        "saved_locations",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("label", sa.String(8), nullable=False),
        sa.Column("name", sa.String(128), nullable=False),
        sa.Column("point", Geography(geometry_type="POINT", srid=4326)),
        sa.Column("address", sa.String(512), nullable=False),
        sa.Column("short_name", sa.String(128), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="identity",
    )
    op.create_index("ix_saved_locations_user", "saved_locations", ["user_id"], schema="identity")
    op.create_index("ix_saved_locations_tenant", "saved_locations", ["tenant_id"], schema="identity")

    # ---------- identity.refresh_tokens ----------
    op.create_table(
        "refresh_tokens",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("device_id", sa.String(128), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True)),
        sa.Column("revoked_at", sa.DateTime(timezone=True)),
        sa.Column("replaced_by", sa.dialects.postgresql.UUID(as_uuid=True)),
        schema="identity",
    )
    op.create_index("ix_refresh_user_device", "refresh_tokens", ["user_id", "device_id"],
                    schema="identity")
    op.create_index("ix_refresh_tokens_tenant", "refresh_tokens", ["tenant_id"], schema="identity")

    # ---------- identity.email_verifications ----------
    op.create_table(
        "email_verifications",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("token_sha256", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="identity",
    )
    op.create_index("ix_email_verifications_token", "email_verifications", ["token_sha256"],
                    schema="identity", unique=True)
    op.create_index("ix_email_verifications_tenant", "email_verifications", ["tenant_id"],
                    schema="identity")

    # ---------- identity.devices ----------
    op.create_table(
        "devices",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("device_fingerprint", sa.String(128), nullable=False),
        sa.Column("platform", sa.String(16), nullable=False),
        sa.Column("fcm_token", sa.String(512)),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.UniqueConstraint("user_id", "device_fingerprint", name="uq_devices_user_fp"),
        schema="identity",
    )
    op.create_index("ix_devices_tenant", "devices", ["tenant_id"], schema="identity")

    # ---------- rides.schedules ----------
    op.create_table(
        "schedules",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(8), nullable=False),  # DRIVER | RIDER
        sa.Column("origin", Geography(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("origin_address", sa.String(512), nullable=False),
        sa.Column("destination", Geography(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("destination_address", sa.String(512), nullable=False),
        sa.Column("departure_time", sa.Time(timezone=False), nullable=False),
        sa.Column("days_of_week", sa.dialects.postgresql.ARRAY(sa.Integer), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("version", sa.Integer, nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("deleted_at", sa.DateTime(timezone=True)),
        schema="rides",
    )
    op.create_index("ix_schedules_tenant", "schedules", ["tenant_id"], schema="rides")
    op.create_index("ix_schedules_user", "schedules", ["user_id"], schema="rides")
    op.execute(
        "CREATE INDEX ix_schedules_origin_gix ON rides.schedules USING GIST (origin)"
    )
    op.execute(
        "CREATE INDEX ix_schedules_active_partial "
        "ON rides.schedules (tenant_id, role) WHERE is_active = true AND deleted_at IS NULL"
    )

    # ---------- rides.matches ----------
    op.create_table(
        "matches",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("schedule_a_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("rides.schedules.id", ondelete="CASCADE"), nullable=False),
        sa.Column("schedule_b_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("rides.schedules.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_a_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_b_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("score", sa.Float, nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'PENDING'")),
        sa.Column("version", sa.Integer, nullable=False, server_default=sa.text("1")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="rides",
    )
    op.create_index("ix_matches_tenant", "matches", ["tenant_id"], schema="rides")
    op.create_index("ix_matches_user_a", "matches", ["user_a_id"], schema="rides")
    op.create_index("ix_matches_user_b", "matches", ["user_b_id"], schema="rides")

    # ---------- rides.rides ----------
    op.create_table(
        "rides",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("match_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("rides.matches.id", ondelete="SET NULL")),
        sa.Column("instant_booking_id", sa.dialects.postgresql.UUID(as_uuid=True)),
        sa.Column("driver_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("rider_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'SCHEDULED'")),
        sa.Column("version", sa.Integer, nullable=False, server_default=sa.text("1")),
        sa.Column("started_at", sa.DateTime(timezone=True)),
        sa.Column("completed_at", sa.DateTime(timezone=True)),
        sa.Column("distance_km", sa.Float),
        sa.Column("occupancy", sa.Integer),
        sa.Column("fuel_type", sa.String(16)),
        sa.Column("co2_saved_g_per_person", sa.Integer),
        sa.Column("actual_fare_inr", sa.Numeric(10, 2)),
        sa.Column("origin_address", sa.String(512)),
        sa.Column("destination_address", sa.String(512)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="rides",
    )
    op.create_index("ix_rides_tenant", "rides", ["tenant_id"], schema="rides")
    op.create_index("ix_rides_driver", "rides", ["driver_user_id"], schema="rides")
    op.create_index("ix_rides_rider", "rides", ["rider_user_id"], schema="rides")

    # ---------- rides.instant_bookings ----------
    op.create_table(
        "instant_bookings",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("identity.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("origin", Geography(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("origin_address", sa.String(512), nullable=False),
        sa.Column("destination", Geography(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("destination_address", sa.String(512), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'SEARCHING'")),
        sa.Column("version", sa.Integer, nullable=False, server_default=sa.text("1")),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("matched_ride_id", sa.dialects.postgresql.UUID(as_uuid=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="rides",
    )
    op.create_index("ix_ib_tenant", "instant_bookings", ["tenant_id"], schema="rides")
    op.create_index("ix_ib_user", "instant_bookings", ["user_id"], schema="rides")
    op.execute(
        "CREATE UNIQUE INDEX ix_ib_user_active ON rides.instant_bookings (user_id) "
        "WHERE status = 'SEARCHING'"
    )

    # ---------- rides.ratings ----------
    op.create_table(
        "ratings",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("ride_id", sa.dialects.postgresql.UUID(as_uuid=True),
                  sa.ForeignKey("rides.rides.id", ondelete="CASCADE"), nullable=False),
        sa.Column("rater_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("ratee_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("stars", sa.Integer, nullable=False),
        sa.Column("text", sa.String(1024)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.CheckConstraint("stars BETWEEN 1 AND 5", name="ck_ratings_stars"),
        schema="rides",
    )
    op.create_index("ix_ratings_tenant", "ratings", ["tenant_id"], schema="rides")
    op.create_index("ix_ratings_ratee", "ratings", ["ratee_user_id"], schema="rides")

    # ---------- platform.notifications ----------
    op.create_table(
        "notifications",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("kind", sa.String(64), nullable=False),
        sa.Column("title", sa.String(256), nullable=False),
        sa.Column("body", sa.String(1024), nullable=False),
        sa.Column("data", sa.dialects.postgresql.JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("delivered_via", sa.String(16), nullable=False),  # realtime | fcm | inapp
        sa.Column("read_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        schema="platform",
    )
    op.create_index("ix_notifications_tenant_user", "notifications", ["tenant_id", "user_id"],
                    schema="platform")

    # ---------- platform.reports ----------
    op.create_table(
        "reports",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), primary_key=True,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("ride_id", sa.dialects.postgresql.UUID(as_uuid=True)),
        sa.Column("reporter_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("target_user_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("category", sa.String(32), nullable=False),
        sa.Column("description", sa.String(2048)),
        sa.Column("status", sa.String(16), nullable=False, server_default=sa.text("'OPEN'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("resolved_at", sa.DateTime(timezone=True)),
        schema="platform",
    )
    op.create_index("ix_reports_tenant", "reports", ["tenant_id"], schema="platform")
    op.create_index("ix_reports_target", "reports", ["target_user_id"], schema="platform")
    op.create_index(
        "ix_reports_open_target",
        "reports",
        ["target_user_id", "reporter_user_id"],
        schema="platform",
        postgresql_where=sa.text("status = 'OPEN'"),
    )

    # ---------- platform.analytics_events (regular table; partitioned in 0005) ----------
    op.create_table(
        "analytics_events",
        sa.Column("id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False,
                  server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", sa.dialects.postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("user_id", sa.dialects.postgresql.UUID(as_uuid=True)),
        sa.Column("event_type", sa.String(64), nullable=False),
        sa.Column("payload", sa.dialects.postgresql.JSONB, nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("id", "occurred_at"),
        schema="platform",
    )
    op.create_index("ix_analytics_tenant", "analytics_events", ["tenant_id"], schema="platform")


def downgrade() -> None:
    # Best-effort teardown — order matters for FK constraints.
    op.drop_table("analytics_events", schema="platform")
    op.drop_table("reports", schema="platform")
    op.drop_table("notifications", schema="platform")
    op.drop_table("ratings", schema="rides")
    op.drop_table("instant_bookings", schema="rides")
    op.drop_table("rides", schema="rides")
    op.drop_table("matches", schema="rides")
    op.drop_table("schedules", schema="rides")
    op.drop_table("devices", schema="identity")
    op.drop_table("email_verifications", schema="identity")
    op.drop_table("refresh_tokens", schema="identity")
    op.drop_table("saved_locations", schema="identity")
    op.drop_table("vehicles", schema="identity")
    op.drop_table("users", schema="identity")
    op.drop_table("tenants", schema="identity")
    op.execute("DROP SCHEMA IF EXISTS shared CASCADE")
    op.execute("DROP SCHEMA IF EXISTS platform CASCADE")
    op.execute("DROP SCHEMA IF EXISTS rides CASCADE")
    op.execute("DROP SCHEMA IF EXISTS identity CASCADE")
