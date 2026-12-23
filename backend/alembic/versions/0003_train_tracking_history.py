"""Add station coordinates and train_tracking_history table.

Revision ID: 0003_train_tracking_history
Revises: 0002_add_railway_routes
Create Date: 2026-12-23
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_train_tracking_history"
down_revision: Union[str, None] = "0002_add_railway_routes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "stations" in tables:
        cols = {c["name"] for c in inspector.get_columns("stations")}
        if "latitude" not in cols:
            op.add_column("stations", sa.Column("latitude", sa.Float(), nullable=True))
        if "longitude" not in cols:
            op.add_column("stations", sa.Column("longitude", sa.Float(), nullable=True))

    if "train_tracking_history" not in tables:
        op.create_table(
            "train_tracking_history",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("train_id", sa.String(64), sa.ForeignKey("trains.id", ondelete="CASCADE"), nullable=False),
            sa.Column("station_code", sa.String(16), nullable=False),
            sa.Column("previous_station_code", sa.String(16), nullable=True),
            sa.Column("next_station_code", sa.String(16), nullable=True),
            sa.Column("latitude", sa.Float(), nullable=False),
            sa.Column("longitude", sa.Float(), nullable=False),
            sa.Column("progress_pct", sa.Float(), nullable=False),
            sa.Column("delay_min", sa.Float(), nullable=False),
            sa.Column("movement_status", sa.String(64), nullable=False),
            sa.Column("tracking_mode", sa.String(80), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )
        op.create_index("ix_train_tracking_history_train_id", "train_tracking_history", ["train_id"])


def downgrade() -> None:
    op.drop_index("ix_train_tracking_history_train_id", table_name="train_tracking_history")
    op.drop_table("train_tracking_history")
