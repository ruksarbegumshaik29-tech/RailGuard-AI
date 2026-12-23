"""Initial SQLAlchemy schema for RAILGUARD AI.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-23
"""

from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing = set(inspector.get_table_names())

    if "stations" not in existing:
        op.create_table(
            "stations",
            sa.Column("code", sa.String(16), primary_key=True),
            sa.Column("name", sa.String(120), nullable=False),
            sa.Column("distance_km", sa.Integer(), nullable=False),
            sa.Column("platforms", sa.Integer(), nullable=False),
            sa.Column("has_loop", sa.Integer(), nullable=False),
            sa.Column("characteristics", sa.Text(), nullable=False),
        )

    if "trains" not in existing:
        op.create_table(
            "trains",
            sa.Column("id", sa.String(64), primary_key=True),
            sa.Column("name", sa.String(160), nullable=False),
            sa.Column("train_number", sa.String(16), nullable=True),
            sa.Column("priority", sa.Integer(), nullable=False),
            sa.Column("departure_time", sa.String(16), nullable=False),
            sa.Column("assumed_passengers", sa.Integer(), nullable=False),
            sa.Column("service_type", sa.String(120), nullable=False),
        )
        op.create_index("ix_trains_train_number", "trains", ["train_number"])

    if "route_schedules" not in existing:
        op.create_table(
            "route_schedules",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("train_id", sa.String(64), sa.ForeignKey("trains.id", ondelete="CASCADE"), nullable=False),
            sa.Column("station_code", sa.String(16), sa.ForeignKey("stations.code", ondelete="CASCADE"), nullable=False),
            sa.Column("stop_order", sa.Integer(), nullable=False),
            sa.Column("scheduled_arrival_min", sa.Integer(), nullable=False),
            sa.Column("halt_duration_min", sa.Float(), nullable=False),
            sa.Column("scheduled_run_min", sa.Float(), nullable=False),
            sa.Column("recovery_buffer_min", sa.Float(), nullable=False),
            sa.UniqueConstraint("train_id", "station_code", name="uq_route_train_station"),
        )

    if "users" not in existing:
        op.create_table(
            "users",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("full_name", sa.String(120), nullable=False),
            sa.Column("email", sa.String(180), nullable=False, unique=True),
            sa.Column("mobile_number", sa.String(20), nullable=False),
            sa.Column("state", sa.String(100), nullable=False),
            sa.Column("password_hash", sa.Text(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "auth_sessions" not in existing:
        op.create_table(
            "auth_sessions",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
            sa.Column("expires_at", sa.String(40), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "simulation_scenarios" not in existing:
        op.create_table(
            "simulation_scenarios",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_name", sa.String(180), nullable=False),
            sa.Column("parameters_json", sa.Text(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "simulation_results" not in existing:
        op.create_table(
            "simulation_results",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_id", sa.Integer(), sa.ForeignKey("simulation_scenarios.id", ondelete="SET NULL"), nullable=True),
            sa.Column("recommended_strategy", sa.String(180), nullable=False),
            sa.Column("total_propagated_delay_min", sa.Float(), nullable=False),
            sa.Column("passenger_minutes_lost", sa.Integer(), nullable=False),
            sa.Column("conflicts_count", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "simulation_history" not in existing:
        op.create_table(
            "simulation_history",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_name", sa.String(180), nullable=False),
            sa.Column("train1_delay_min", sa.Float(), nullable=False),
            sa.Column("weather", sa.String(40), nullable=False),
            sa.Column("recommended_strategy", sa.String(180), nullable=False),
            sa.Column("passenger_minutes_lost", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "delay_predictions" not in existing:
        op.create_table(
            "delay_predictions",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("train_id", sa.String(64), nullable=False),
            sa.Column("station_code", sa.String(16), nullable=False),
            sa.Column("previous_delay_min", sa.Float(), nullable=False),
            sa.Column("weather_category", sa.String(32), nullable=False),
            sa.Column("rainfall_mm", sa.Float(), nullable=False),
            sa.Column("fog_severity", sa.Float(), nullable=False),
            sa.Column("predicted_next_delay_min", sa.Float(), nullable=False),
            sa.Column("delay_change_min", sa.Float(), nullable=False),
            sa.Column("uncertainty_std_min", sa.Float(), nullable=False),
            sa.Column("ci_low_min", sa.Float(), nullable=False),
            sa.Column("ci_high_min", sa.Float(), nullable=False),
            sa.Column("model_name", sa.String(160), nullable=False),
            sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "delay_dna_records" not in existing:
        op.create_table(
            "delay_dna_records",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("fingerprint_id", sa.String(40), nullable=False),
            sa.Column("train_id", sa.String(64), nullable=False),
            sa.Column("original_delay_source", sa.String(120), nullable=False),
            sa.Column("weather_category", sa.String(32), nullable=False),
            sa.Column("propagation_intensity_score", sa.Float(), nullable=False),
            sa.Column("total_accumulated_delay_min", sa.Float(), nullable=False),
            sa.Column("bottlenecks_json", sa.Text(), nullable=False),
            sa.Column("recovery_stations_json", sa.Text(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "recovery_plans" not in existing:
        op.create_table(
            "recovery_plans",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_id", sa.Integer(), sa.ForeignKey("simulation_scenarios.id", ondelete="SET NULL"), nullable=True),
            sa.Column("scenario_name", sa.String(180), nullable=False),
            sa.Column("strategy_id", sa.String(64), nullable=False),
            sa.Column("strategy_name", sa.String(180), nullable=False),
            sa.Column("final_delay_train1_min", sa.Float(), nullable=False),
            sa.Column("final_delay_train2_min", sa.Float(), nullable=False),
            sa.Column("total_propagated_delay_min", sa.Float(), nullable=False),
            sa.Column("delay_reduction_min", sa.Float(), nullable=False),
            sa.Column("passenger_minutes_lost", sa.Integer(), nullable=False),
            sa.Column("fairness_score", sa.Float(), nullable=False),
            sa.Column("objective_score", sa.Float(), nullable=False),
            sa.Column("recommended", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "passenger_impact_records" not in existing:
        op.create_table(
            "passenger_impact_records",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_name", sa.String(180), nullable=False),
            sa.Column("train1_passengers", sa.Integer(), nullable=False),
            sa.Column("train2_passengers", sa.Integer(), nullable=False),
            sa.Column("total_passenger_minutes_lost", sa.Integer(), nullable=False),
            sa.Column("train1_passenger_minutes", sa.Integer(), nullable=False),
            sa.Column("train2_passenger_minutes", sa.Integer(), nullable=False),
            sa.Column("fairness_score", sa.Float(), nullable=False),
            sa.Column("assumption_label", sa.String(200), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "what_if_results" not in existing:
        op.create_table(
            "what_if_results",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("scenario_name", sa.String(180), nullable=False),
            sa.Column("parameters_json", sa.Text(), nullable=False),
            sa.Column("recommended_strategy", sa.String(180), nullable=False),
            sa.Column("total_delay_min", sa.Float(), nullable=False),
            sa.Column("baseline_delay_min", sa.Float(), nullable=False),
            sa.Column("delay_delta_min", sa.Float(), nullable=False),
            sa.Column("passenger_minutes_lost", sa.Integer(), nullable=False),
            sa.Column("conflicts_count", sa.Integer(), nullable=False),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "incidents" not in existing:
        op.create_table(
            "incidents",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("station_code", sa.String(16), nullable=False),
            sa.Column("affected_segment", sa.String(80), nullable=False),
            sa.Column("affected_trains_json", sa.Text(), nullable=False),
            sa.Column("incident_type", sa.String(80), nullable=False),
            sa.Column("severity", sa.String(32), nullable=False),
            sa.Column("description", sa.Text(), nullable=False),
            sa.Column("reported_by", sa.String(120), nullable=False),
            sa.Column("status", sa.String(32), nullable=False, server_default="ACTIVE"),
            sa.Column("human_assessment_required", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("suspends_recovery_suggestions", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("ml_model_used", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("created_at", sa.String(40), nullable=False),
        )

    if "model_metadata" not in existing:
        op.create_table(
            "model_metadata",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("model_name", sa.String(160), nullable=False),
            sa.Column("dataset_size", sa.Integer(), nullable=False),
            sa.Column("mae_min", sa.Float(), nullable=False),
            sa.Column("rmse_min", sa.Float(), nullable=False),
            sa.Column("r2_score", sa.Float(), nullable=False),
            sa.Column("trained_at", sa.String(40), nullable=False),
        )


def downgrade() -> None:
    for tbl in [
        "model_metadata",
        "incidents",
        "what_if_results",
        "passenger_impact_records",
        "recovery_plans",
        "delay_dna_records",
        "delay_predictions",
        "simulation_history",
        "simulation_results",
        "simulation_scenarios",
        "auth_sessions",
        "users",
        "route_schedules",
        "trains",
        "stations",
    ]:
        op.drop_table(tbl)
