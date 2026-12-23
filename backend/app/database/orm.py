"""SQLAlchemy ORM models and engine/session configuration for RAILGUARD AI.

Supports PostgreSQL in production (via DATABASE_URL) and SQLite for local
development by default.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Generator

from dotenv import load_dotenv
from sqlalchemy import (
    Boolean,
    Column,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BACKEND_DIR / ".env")

DEFAULT_SQLITE_PATH = BACKEND_DIR / "data" / "railguard.db"


def get_database_url() -> str:
    """Return normalized DATABASE_URL (PostgreSQL in prod, SQLite locally)."""
    raw_url = os.getenv("DATABASE_URL", "").strip()
    if not raw_url:
        DEFAULT_SQLITE_PATH.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{DEFAULT_SQLITE_PATH.as_posix()}"
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql://", 1)
    return raw_url


DATABASE_URL = get_database_url()
IS_SQLITE = DATABASE_URL.startswith("sqlite")

connect_args = {"check_same_thread": False} if IS_SQLITE else {}
engine = create_engine(
    DATABASE_URL,
    connect_args=connect_args,
    pool_pre_ping=not IS_SQLITE,
    future=True,
)
SessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


class Station(Base):
    __tablename__ = "stations"

    code = Column(String(16), primary_key=True)
    name = Column(String(120), nullable=False)
    distance_km = Column(Integer, nullable=False)
    platforms = Column(Integer, nullable=False)
    has_loop = Column(Integer, nullable=False)
    characteristics = Column(Text, nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)


class TrainTrackingHistory(Base):
    __tablename__ = "train_tracking_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    train_id = Column(String(64), ForeignKey("trains.id", ondelete="CASCADE"), nullable=False, index=True)
    station_code = Column(String(16), nullable=False)
    previous_station_code = Column(String(16), nullable=True)
    next_station_code = Column(String(16), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    progress_pct = Column(Float, nullable=False)
    delay_min = Column(Float, nullable=False)
    movement_status = Column(String(64), nullable=False)
    tracking_mode = Column(String(80), nullable=False)
    created_at = Column(String(40), nullable=False)


class RailwayRoute(Base):
    __tablename__ = "railway_routes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    code = Column(String(40), nullable=False, unique=True, index=True)
    name = Column(String(160), nullable=False)
    origin_code = Column(String(16), ForeignKey("stations.code", ondelete="RESTRICT"), nullable=False)
    destination_code = Column(String(16), ForeignKey("stations.code", ondelete="RESTRICT"), nullable=False)
    total_distance_km = Column(Integer, nullable=False)
    stations_count = Column(Integer, nullable=False)
    corridor_description = Column(Text, nullable=False)
    is_simulated = Column(Boolean, nullable=False, default=True)


class Train(Base):
    __tablename__ = "trains"

    id = Column(String(64), primary_key=True)
    name = Column(String(160), nullable=False)
    train_number = Column(String(16), nullable=True, index=True)
    priority = Column(Integer, nullable=False)
    departure_time = Column(String(16), nullable=False)
    assumed_passengers = Column(Integer, nullable=False)
    service_type = Column(String(120), nullable=False)


class RouteSchedule(Base):
    __tablename__ = "route_schedules"
    __table_args__ = (UniqueConstraint("train_id", "station_code", name="uq_route_train_station"),)

    id = Column(Integer, primary_key=True, autoincrement=True)
    train_id = Column(String(64), ForeignKey("trains.id", ondelete="CASCADE"), nullable=False, index=True)
    station_code = Column(String(16), ForeignKey("stations.code", ondelete="CASCADE"), nullable=False, index=True)
    stop_order = Column(Integer, nullable=False)
    scheduled_arrival_min = Column(Integer, nullable=False)
    halt_duration_min = Column(Float, nullable=False)
    scheduled_run_min = Column(Float, nullable=False)
    recovery_buffer_min = Column(Float, nullable=False)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, autoincrement=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), nullable=False, unique=True, index=True)
    mobile_number = Column(String(20), nullable=False)
    state = Column(String(100), nullable=False)
    password_hash = Column(Text, nullable=False)
    created_at = Column(String(40), nullable=False)


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), nullable=False, unique=True, index=True)
    expires_at = Column(String(40), nullable=False)
    created_at = Column(String(40), nullable=False)


class SimulationScenario(Base):
    __tablename__ = "simulation_scenarios"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_name = Column(String(180), nullable=False)
    parameters_json = Column(Text, nullable=False)
    created_at = Column(String(40), nullable=False)


class SimulationResult(Base):
    __tablename__ = "simulation_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_id = Column(Integer, ForeignKey("simulation_scenarios.id", ondelete="SET NULL"), nullable=True)
    recommended_strategy = Column(String(180), nullable=False)
    total_propagated_delay_min = Column(Float, nullable=False)
    passenger_minutes_lost = Column(Integer, nullable=False)
    conflicts_count = Column(Integer, nullable=False)
    created_at = Column(String(40), nullable=False)


class SimulationHistory(Base):
    __tablename__ = "simulation_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_name = Column(String(180), nullable=False)
    train1_delay_min = Column(Float, nullable=False)
    weather = Column(String(40), nullable=False)
    recommended_strategy = Column(String(180), nullable=False)
    passenger_minutes_lost = Column(Integer, nullable=False)
    created_at = Column(String(40), nullable=False)


class DelayPredictionRecord(Base):
    __tablename__ = "delay_predictions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    train_id = Column(String(64), nullable=False, index=True)
    station_code = Column(String(16), nullable=False, index=True)
    previous_delay_min = Column(Float, nullable=False)
    weather_category = Column(String(32), nullable=False)
    rainfall_mm = Column(Float, nullable=False)
    fog_severity = Column(Float, nullable=False)
    predicted_next_delay_min = Column(Float, nullable=False)
    delay_change_min = Column(Float, nullable=False)
    uncertainty_std_min = Column(Float, nullable=False)
    ci_low_min = Column(Float, nullable=False)
    ci_high_min = Column(Float, nullable=False)
    model_name = Column(String(160), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(String(40), nullable=False)


class DelayDNARecord(Base):
    __tablename__ = "delay_dna_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    fingerprint_id = Column(String(40), nullable=False, index=True)
    train_id = Column(String(64), nullable=False, index=True)
    original_delay_source = Column(String(120), nullable=False)
    weather_category = Column(String(32), nullable=False)
    propagation_intensity_score = Column(Float, nullable=False)
    total_accumulated_delay_min = Column(Float, nullable=False)
    bottlenecks_json = Column(Text, nullable=False)
    recovery_stations_json = Column(Text, nullable=False)
    created_at = Column(String(40), nullable=False)


class RecoveryPlanRecord(Base):
    __tablename__ = "recovery_plans"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_id = Column(Integer, ForeignKey("simulation_scenarios.id", ondelete="SET NULL"), nullable=True)
    scenario_name = Column(String(180), nullable=False)
    strategy_id = Column(String(64), nullable=False)
    strategy_name = Column(String(180), nullable=False)
    final_delay_train1_min = Column(Float, nullable=False)
    final_delay_train2_min = Column(Float, nullable=False)
    total_propagated_delay_min = Column(Float, nullable=False)
    delay_reduction_min = Column(Float, nullable=False)
    passenger_minutes_lost = Column(Integer, nullable=False)
    fairness_score = Column(Float, nullable=False)
    objective_score = Column(Float, nullable=False)
    recommended = Column(Boolean, nullable=False, default=False)
    created_at = Column(String(40), nullable=False)


class PassengerImpactRecord(Base):
    __tablename__ = "passenger_impact_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_name = Column(String(180), nullable=False)
    train1_passengers = Column(Integer, nullable=False)
    train2_passengers = Column(Integer, nullable=False)
    total_passenger_minutes_lost = Column(Integer, nullable=False)
    train1_passenger_minutes = Column(Integer, nullable=False)
    train2_passenger_minutes = Column(Integer, nullable=False)
    fairness_score = Column(Float, nullable=False)
    assumption_label = Column(String(200), nullable=False)
    created_at = Column(String(40), nullable=False)


class WhatIfResultRecord(Base):
    __tablename__ = "what_if_results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_name = Column(String(180), nullable=False)
    parameters_json = Column(Text, nullable=False)
    recommended_strategy = Column(String(180), nullable=False)
    total_delay_min = Column(Float, nullable=False)
    baseline_delay_min = Column(Float, nullable=False)
    delay_delta_min = Column(Float, nullable=False)
    passenger_minutes_lost = Column(Integer, nullable=False)
    conflicts_count = Column(Integer, nullable=False)
    created_at = Column(String(40), nullable=False)


class Incident(Base):
    __tablename__ = "incidents"

    id = Column(Integer, primary_key=True, autoincrement=True)
    station_code = Column(String(16), nullable=False)
    affected_segment = Column(String(80), nullable=False)
    affected_trains_json = Column(Text, nullable=False)
    incident_type = Column(String(80), nullable=False)
    severity = Column(String(32), nullable=False)
    description = Column(Text, nullable=False)
    reported_by = Column(String(120), nullable=False)
    status = Column(String(32), nullable=False, default="ACTIVE")
    human_assessment_required = Column(Integer, nullable=False, default=1)
    suspends_recovery_suggestions = Column(Integer, nullable=False, default=1)
    ml_model_used = Column(Integer, nullable=False, default=0)
    created_at = Column(String(40), nullable=False)


class ModelMetadata(Base):
    __tablename__ = "model_metadata"

    id = Column(Integer, primary_key=True, autoincrement=True)
    model_name = Column(String(160), nullable=False)
    dataset_size = Column(Integer, nullable=False)
    mae_min = Column(Float, nullable=False)
    rmse_min = Column(Float, nullable=False)
    r2_score = Column(Float, nullable=False)
    trained_at = Column(String(40), nullable=False)
