"""Add railway_routes table for corridor metadata.

Revision ID: 0002_add_railway_routes
Revises: 0001_initial_schema
Create Date: 2026-12-23
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_add_railway_routes"
down_revision: Union[str, None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "railway_routes" not in set(inspector.get_table_names()):
        op.create_table(
            "railway_routes",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("code", sa.String(40), nullable=False, unique=True),
            sa.Column("name", sa.String(160), nullable=False),
            sa.Column("origin_code", sa.String(16), sa.ForeignKey("stations.code", ondelete="RESTRICT"), nullable=False),
            sa.Column("destination_code", sa.String(16), sa.ForeignKey("stations.code", ondelete="RESTRICT"), nullable=False),
            sa.Column("total_distance_km", sa.Integer(), nullable=False),
            sa.Column("stations_count", sa.Integer(), nullable=False),
            sa.Column("corridor_description", sa.Text(), nullable=False),
            sa.Column("is_simulated", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
        op.create_index("ix_railway_routes_code", "railway_routes", ["code"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_railway_routes_code", table_name="railway_routes")
    op.drop_table("railway_routes")
