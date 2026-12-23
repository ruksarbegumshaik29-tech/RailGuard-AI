"""SQLAlchemy-backed database initialization, synthetic seed data, and CRUD operations."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func, inspect, or_, select, text

from .orm import (
    AuthSession,
    Base,
    DATABASE_URL,
    DelayDNARecord,
    DelayPredictionRecord,
    IS_SQLITE,
    Incident,
    ModelMetadata,
    PassengerImpactRecord,
    RailwayRoute,
    RecoveryPlanRecord,
    RouteSchedule,
    SessionLocal,
    SimulationHistory,
    SimulationResult,
    SimulationScenario,
    Station,
    Train,
    TrainTrackingHistory,
    User,
    WhatIfResultRecord,
    engine,
)

SEED_STATIONS = [
    ("VSKP", "Visakhapatnam", 0, 8, 1, "Origin Junction • High Platform Capacity", 17.7215, 83.2896),
    ("DVD", "Duvvada", 18, 4, 1, "Suburban & Freight Junction • Fog-Prone", 17.6868, 83.1497),
    ("AKP", "Anakapalle", 33, 3, 0, "Intermediate Town Station", 17.6908, 83.0056),
    ("YLM", "Elamanchili", 55, 2, 0, "Rural Block Section • Limited Loop", 17.5542, 82.8511),
    ("TUNI", "Tuni", 97, 3, 1, "Mid-Corridor Loop & Overtake Point", 17.3586, 82.5484),
    ("ANV", "Annavaram", 114, 3, 0, "Pilgrim Halt • Moderate Dwell", 17.2837, 82.4044),
    ("SLO", "Samalkot", 151, 4, 1, "Major Junction • Kakinada Branch Merge", 17.0537, 82.1726),
    ("RJY", "Rajahmundry", 201, 5, 1, "Terminal Junction • Godavari Bridge Approach", 16.9841, 81.7916),
]

SEED_ROUTES = [
    (
        "VSKP_RJY_MAIN",
        "Visakhapatnam – Rajahmundry Main Line Corridor (Simulated)",
        "VSKP",
        "RJY",
        201,
        8,
        "VSKP -> DVD -> AKP -> YLM -> TUNI -> ANV -> SLO -> RJY (8-station simulated Andhra Pradesh corridor)",
        True,
    ),
]

SEED_TRAINS = [
    ("12727_GODAVARI_EXP", "12727 Godavari Express (Simulated)", "12727", 1, "06:00", 1200, "High-Priority Superfast Express"),
    ("17240_VSKP_RJY_PASS", "17240 VSKP-RJY Passenger (Simulated)", "17240", 2, "06:16", 850, "Stopping Regional Passenger Service"),
]

SEED_SCHEDULES = [
    # 12727 Godavari Express
    ("12727_GODAVARI_EXP", "VSKP", 1, 0, 0.0, 0.0, 0.0),
    ("12727_GODAVARI_EXP", "DVD", 2, 18, 2.0, 18.0, 1.8),
    ("12727_GODAVARI_EXP", "AKP", 3, 34, 2.0, 14.0, 1.5),
    ("12727_GODAVARI_EXP", "YLM", 4, 56, 1.0, 20.0, 2.0),
    ("12727_GODAVARI_EXP", "TUNI", 5, 94, 3.0, 37.0, 3.5),
    ("12727_GODAVARI_EXP", "ANV", 6, 112, 2.0, 15.0, 1.6),
    ("12727_GODAVARI_EXP", "SLO", 7, 146, 5.0, 32.0, 4.0),
    ("12727_GODAVARI_EXP", "RJY", 8, 192, 0.0, 41.0, 4.5),
    # 17240 VSKP-RJY Passenger
    ("17240_VSKP_RJY_PASS", "VSKP", 1, 16, 0.0, 0.0, 0.0),
    ("17240_VSKP_RJY_PASS", "DVD", 2, 38, 3.0, 22.0, 2.2),
    ("17240_VSKP_RJY_PASS", "AKP", 3, 58, 3.0, 17.0, 2.0),
    ("17240_VSKP_RJY_PASS", "YLM", 4, 84, 2.0, 23.0, 2.5),
    ("17240_VSKP_RJY_PASS", "TUNI", 5, 128, 5.0, 42.0, 4.5),
    ("17240_VSKP_RJY_PASS", "ANV", 6, 150, 3.0, 17.0, 2.0),
    ("17240_VSKP_RJY_PASS", "SLO", 7, 192, 6.0, 39.0, 4.8),
    ("17240_VSKP_RJY_PASS", "RJY", 8, 245, 0.0, 47.0, 5.2),
]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _ensure_legacy_sqlite_columns() -> None:
    """Safely add newly introduced columns to pre-existing SQLite databases."""
    if not IS_SQLITE:
        return
    inspector = inspect(engine)
    tables = set(inspector.get_table_names())
    if "trains" in tables:
        cols = {c["name"] for c in inspector.get_columns("trains")}
        if "train_number" not in cols:
            with engine.begin() as conn:
                conn.execute(text("ALTER TABLE trains ADD COLUMN train_number VARCHAR(16)"))
    if "stations" in tables:
        cols = {c["name"] for c in inspector.get_columns("stations")}
        with engine.begin() as conn:
            if "latitude" not in cols:
                conn.execute(text("ALTER TABLE stations ADD COLUMN latitude FLOAT"))
            if "longitude" not in cols:
                conn.execute(text("ALTER TABLE stations ADD COLUMN longitude FLOAT"))


def init_db() -> None:
    """Create all ORM tables and seed deterministic corridor reference data."""
    Base.metadata.create_all(bind=engine)
    _ensure_legacy_sqlite_columns()

    with SessionLocal() as session:
        for code, name, dist, plats, loop, chars, lat, lng in SEED_STATIONS:
            existing = session.get(Station, code)
            if existing:
                existing.name = name
                existing.distance_km = dist
                existing.platforms = plats
                existing.has_loop = loop
                existing.characteristics = chars
                existing.latitude = lat
                existing.longitude = lng
            else:
                session.add(
                    Station(
                        code=code,
                        name=name,
                        distance_km=dist,
                        platforms=plats,
                        has_loop=loop,
                        characteristics=chars,
                        latitude=lat,
                        longitude=lng,
                    )
                )

        for tid, name, number, prio, dep, pax, stype in SEED_TRAINS:
            existing = session.get(Train, tid)
            if existing:
                existing.name = name
                existing.train_number = number
                existing.priority = prio
                existing.departure_time = dep
                existing.assumed_passengers = pax
                existing.service_type = stype
            else:
                session.add(
                    Train(
                        id=tid,
                        name=name,
                        train_number=number,
                        priority=prio,
                        departure_time=dep,
                        assumed_passengers=pax,
                        service_type=stype,
                    )
                )

        session.flush()

        for rcode, rname, orig, dest, dist_km, scount, rdesc, is_sim in SEED_ROUTES:
            existing_route = session.execute(
                select(RailwayRoute).where(RailwayRoute.code == rcode)
            ).scalar_one_or_none()
            if existing_route:
                existing_route.name = rname
                existing_route.origin_code = orig
                existing_route.destination_code = dest
                existing_route.total_distance_km = dist_km
                existing_route.stations_count = scount
                existing_route.corridor_description = rdesc
                existing_route.is_simulated = is_sim
            else:
                session.add(
                    RailwayRoute(
                        code=rcode,
                        name=rname,
                        origin_code=orig,
                        destination_code=dest,
                        total_distance_km=dist_km,
                        stations_count=scount,
                        corridor_description=rdesc,
                        is_simulated=is_sim,
                    )
                )

        for tid, scode, order, arr_min, halt, run_min, buf in SEED_SCHEDULES:
            stmt = select(RouteSchedule).where(
                RouteSchedule.train_id == tid,
                RouteSchedule.station_code == scode,
            )
            existing = session.execute(stmt).scalar_one_or_none()
            if existing:
                existing.stop_order = order
                existing.scheduled_arrival_min = arr_min
                existing.halt_duration_min = halt
                existing.scheduled_run_min = run_min
                existing.recovery_buffer_min = buf
            else:
                session.add(
                    RouteSchedule(
                        train_id=tid,
                        station_code=scode,
                        stop_order=order,
                        scheduled_arrival_min=arr_min,
                        halt_duration_min=halt,
                        scheduled_run_min=run_min,
                        recovery_buffer_min=buf,
                    )
                )

        session.commit()


def check_db_connection() -> bool:
    """Execute a lightweight SELECT 1 probe to verify live database connectivity."""
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception:
        return False


def get_db_info() -> Dict[str, Any]:
    return {
        "connected": check_db_connection(),
        "dialect": "sqlite" if IS_SQLITE else "postgresql",
        "orm": "SQLAlchemy 2.x",
        "migrations": "Alembic",
        "configured_via_env": bool(not IS_SQLITE),
        "tables_count": len(Base.metadata.tables),
        "url_scheme": DATABASE_URL.split("://", 1)[0],
    }


def get_railway_routes() -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = session.execute(select(RailwayRoute).order_by(RailwayRoute.id.asc())).scalars().all()
        return [
            {
                "id": r.id,
                "code": r.code,
                "name": r.name,
                "origin_code": r.origin_code,
                "destination_code": r.destination_code,
                "total_distance_km": r.total_distance_km,
                "stations_count": r.stations_count,
                "corridor_description": r.corridor_description,
                "is_simulated": bool(r.is_simulated),
            }
            for r in rows
        ]


def _station_to_dict(st: Station) -> Dict[str, Any]:
    return {
        "code": st.code,
        "name": st.name,
        "distance_km": st.distance_km,
        "platforms": st.platforms,
        "has_loop": st.has_loop,
        "characteristics": st.characteristics,
        "latitude": st.latitude,
        "longitude": st.longitude,
    }


def log_train_tracking(
    train_id: str,
    station_code: str,
    previous_station_code: Optional[str],
    next_station_code: Optional[str],
    latitude: float,
    longitude: float,
    progress_pct: float,
    delay_min: float,
    movement_status: str,
    tracking_mode: str,
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        rec = TrainTrackingHistory(
            train_id=train_id,
            station_code=station_code,
            previous_station_code=previous_station_code,
            next_station_code=next_station_code,
            latitude=latitude,
            longitude=longitude,
            progress_pct=progress_pct,
            delay_min=delay_min,
            movement_status=movement_status,
            tracking_mode=tracking_mode,
            created_at=now,
        )
        session.add(rec)
        session.commit()
        return rec.id


def get_train_tracking_history(train_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(TrainTrackingHistory)
                .where(TrainTrackingHistory.train_id == train_id)
                .order_by(TrainTrackingHistory.id.desc())
                .limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "train_id": r.train_id,
                "station_code": r.station_code,
                "previous_station_code": r.previous_station_code,
                "next_station_code": r.next_station_code,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "progress_pct": r.progress_pct,
                "delay_min": r.delay_min,
                "movement_status": r.movement_status,
                "tracking_mode": r.tracking_mode,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def _train_to_dict(tr: Train) -> Dict[str, Any]:
    return {
        "id": tr.id,
        "name": tr.name,
        "train_number": tr.train_number or tr.id.split("_", 1)[0],
        "priority": tr.priority,
        "departure_time": tr.departure_time,
        "assumed_passengers": tr.assumed_passengers,
        "service_type": tr.service_type,
    }


def get_stations() -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = session.execute(select(Station).order_by(Station.distance_km.asc())).scalars().all()
        return [_station_to_dict(r) for r in rows]


def get_station_by_code(code: str) -> Optional[Dict[str, Any]]:
    with SessionLocal() as session:
        row = session.get(Station, code.upper())
        return _station_to_dict(row) if row else None


def get_trains() -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = session.execute(select(Train).order_by(Train.priority.asc())).scalars().all()
        return [_train_to_dict(r) for r in rows]


def get_train_by_id(train_id: str) -> Optional[Dict[str, Any]]:
    with SessionLocal() as session:
        row = session.get(Train, train_id)
        return _train_to_dict(row) if row else None


def search_trains(query: str) -> List[Dict[str, Any]]:
    q = f"%{query.strip()}%"
    with SessionLocal() as session:
        stmt = (
            select(Train)
            .where(
                or_(
                    Train.id.ilike(q),
                    Train.name.ilike(q),
                    Train.train_number.ilike(q),
                    Train.service_type.ilike(q),
                )
            )
            .order_by(Train.priority.asc())
        )
        rows = session.execute(stmt).scalars().all()
        return [_train_to_dict(r) for r in rows]


def get_routes(train_id: Optional[str] = None) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        stmt = (
            select(
                RouteSchedule,
                Station.name.label("station_name"),
                Station.distance_km,
                Station.latitude,
                Station.longitude,
            )
            .join(Station, RouteSchedule.station_code == Station.code)
            .order_by(RouteSchedule.train_id.asc(), RouteSchedule.stop_order.asc())
        )
        if train_id:
            stmt = stmt.where(RouteSchedule.train_id == train_id)
        rows = session.execute(stmt).all()
        return [
            {
                "id": r.RouteSchedule.id,
                "train_id": r.RouteSchedule.train_id,
                "station_code": r.RouteSchedule.station_code,
                "station_name": r.station_name,
                "distance_km": r.distance_km,
                "latitude": r.latitude,
                "longitude": r.longitude,
                "stop_order": r.RouteSchedule.stop_order,
                "scheduled_arrival_min": r.RouteSchedule.scheduled_arrival_min,
                "halt_duration_min": r.RouteSchedule.halt_duration_min,
                "scheduled_run_min": r.RouteSchedule.scheduled_run_min,
                "recovery_buffer_min": r.RouteSchedule.recovery_buffer_min,
            }
            for r in rows
        ]


def save_model_metadata(model_name: str, dataset_size: int, mae: float, rmse: float, r2: float) -> None:
    now = _utc_now()
    with SessionLocal() as session:
        session.add(
            ModelMetadata(
                model_name=model_name,
                dataset_size=dataset_size,
                mae_min=mae,
                rmse_min=rmse,
                r2_score=r2,
                trained_at=now,
            )
        )
        session.commit()


def log_prediction_record(
    train_id: str,
    station_code: str,
    previous_delay_min: float,
    weather_category: str,
    rainfall_mm: float,
    fog_severity: float,
    predicted_next_delay_min: float,
    delay_change_min: float,
    uncertainty_std_min: float,
    ci_low_min: float,
    ci_high_min: float,
    model_name: str,
    user_id: Optional[int] = None,
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        rec = DelayPredictionRecord(
            train_id=train_id,
            station_code=station_code,
            previous_delay_min=previous_delay_min,
            weather_category=weather_category,
            rainfall_mm=rainfall_mm,
            fog_severity=fog_severity,
            predicted_next_delay_min=predicted_next_delay_min,
            delay_change_min=delay_change_min,
            uncertainty_std_min=uncertainty_std_min,
            ci_low_min=ci_low_min,
            ci_high_min=ci_high_min,
            model_name=model_name,
            user_id=user_id,
            created_at=now,
        )
        session.add(rec)
        session.commit()
        return rec.id


def get_prediction_history(limit: int = 25) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(DelayPredictionRecord).order_by(DelayPredictionRecord.id.desc()).limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "train_id": r.train_id,
                "station_code": r.station_code,
                "previous_delay_min": r.previous_delay_min,
                "weather_category": r.weather_category,
                "rainfall_mm": r.rainfall_mm,
                "fog_severity": r.fog_severity,
                "predicted_next_delay_min": r.predicted_next_delay_min,
                "delay_change_min": r.delay_change_min,
                "uncertainty_std_min": r.uncertainty_std_min,
                "ci_low_min": r.ci_low_min,
                "ci_high_min": r.ci_high_min,
                "model_name": r.model_name,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def log_delay_dna_record(
    fingerprint_id: str,
    train_id: str,
    original_delay_source: str,
    weather_category: str,
    propagation_intensity_score: float,
    total_accumulated_delay_min: float,
    bottlenecks: List[str],
    recovery_stations: List[str],
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        rec = DelayDNARecord(
            fingerprint_id=fingerprint_id,
            train_id=train_id,
            original_delay_source=original_delay_source,
            weather_category=weather_category,
            propagation_intensity_score=propagation_intensity_score,
            total_accumulated_delay_min=total_accumulated_delay_min,
            bottlenecks_json=json.dumps(bottlenecks),
            recovery_stations_json=json.dumps(recovery_stations),
            created_at=now,
        )
        session.add(rec)
        session.commit()
        return rec.id


def get_delay_dna_history(limit: int = 20) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(select(DelayDNARecord).order_by(DelayDNARecord.id.desc()).limit(limit))
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "fingerprint_id": r.fingerprint_id,
                "train_id": r.train_id,
                "original_delay_source": r.original_delay_source,
                "weather_category": r.weather_category,
                "propagation_intensity_score": r.propagation_intensity_score,
                "total_accumulated_delay_min": r.total_accumulated_delay_min,
                "major_bottlenecks": json.loads(r.bottlenecks_json),
                "recovery_stations": json.loads(r.recovery_stations_json),
                "created_at": r.created_at,
            }
            for r in rows
        ]


def log_simulation_run(
    scenario_name: str,
    params: Dict[str, Any],
    recommended_strategy: str,
    total_delay: float,
    pax_minutes: int,
    conflicts_count: int,
    train1_delay: float,
    weather: str,
    strategies: Optional[List[Dict[str, Any]]] = None,
    passenger_impact: Optional[Dict[str, Any]] = None,
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        scenario = SimulationScenario(
            scenario_name=scenario_name,
            parameters_json=json.dumps(params),
            created_at=now,
        )
        session.add(scenario)
        session.flush()

        session.add(
            SimulationResult(
                scenario_id=scenario.id,
                recommended_strategy=recommended_strategy,
                total_propagated_delay_min=total_delay,
                passenger_minutes_lost=pax_minutes,
                conflicts_count=conflicts_count,
                created_at=now,
            )
        )
        session.add(
            SimulationHistory(
                scenario_name=scenario_name,
                train1_delay_min=train1_delay,
                weather=weather,
                recommended_strategy=recommended_strategy,
                passenger_minutes_lost=pax_minutes,
                created_at=now,
            )
        )

        if strategies:
            for s in strategies:
                session.add(
                    RecoveryPlanRecord(
                        scenario_id=scenario.id,
                        scenario_name=scenario_name,
                        strategy_id=s["strategy_id"],
                        strategy_name=s["strategy_name"],
                        final_delay_train1_min=s["final_delay_train1_min"],
                        final_delay_train2_min=s["final_delay_train2_min"],
                        total_propagated_delay_min=s["total_propagated_delay_min"],
                        delay_reduction_min=s["delay_reduction_min"],
                        passenger_minutes_lost=s["passenger_minutes_lost"],
                        fairness_score=s["fairness_score"],
                        objective_score=s["objective_score"],
                        recommended=bool(s["recommended_in_simulation"]),
                        created_at=now,
                    )
                )

        if passenger_impact:
            session.add(
                PassengerImpactRecord(
                    scenario_name=scenario_name,
                    train1_passengers=int(params.get("train1_passengers", 1200)),
                    train2_passengers=int(params.get("train2_passengers", 850)),
                    total_passenger_minutes_lost=int(passenger_impact["total_passenger_minutes_lost"]),
                    train1_passenger_minutes=int(passenger_impact["train1_passenger_minutes"]),
                    train2_passenger_minutes=int(passenger_impact["train2_passenger_minutes"]),
                    fairness_score=float(passenger_impact["fairness_score"]),
                    assumption_label=str(passenger_impact["assumption_label"]),
                    created_at=now,
                )
            )

        session.commit()
        return scenario.id


def get_simulation_history(limit: int = 20) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(SimulationHistory).order_by(SimulationHistory.id.desc()).limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "scenario_name": r.scenario_name,
                "train1_delay_min": r.train1_delay_min,
                "weather": r.weather,
                "recommended_strategy": r.recommended_strategy,
                "passenger_minutes_lost": r.passenger_minutes_lost,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def get_recovery_plans(limit: int = 25) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(RecoveryPlanRecord).order_by(RecoveryPlanRecord.id.desc()).limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "scenario_id": r.scenario_id,
                "scenario_name": r.scenario_name,
                "strategy_id": r.strategy_id,
                "strategy_name": r.strategy_name,
                "final_delay_train1_min": r.final_delay_train1_min,
                "final_delay_train2_min": r.final_delay_train2_min,
                "total_propagated_delay_min": r.total_propagated_delay_min,
                "delay_reduction_min": r.delay_reduction_min,
                "passenger_minutes_lost": r.passenger_minutes_lost,
                "fairness_score": r.fairness_score,
                "objective_score": r.objective_score,
                "recommended": r.recommended,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def log_passenger_impact_record(
    scenario_name: str,
    train1_passengers: int,
    train2_passengers: int,
    total_passenger_minutes_lost: int,
    train1_passenger_minutes: int,
    train2_passenger_minutes: int,
    fairness_score: float,
    assumption_label: str,
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        rec = PassengerImpactRecord(
            scenario_name=scenario_name,
            train1_passengers=train1_passengers,
            train2_passengers=train2_passengers,
            total_passenger_minutes_lost=total_passenger_minutes_lost,
            train1_passenger_minutes=train1_passenger_minutes,
            train2_passenger_minutes=train2_passenger_minutes,
            fairness_score=fairness_score,
            assumption_label=assumption_label,
            created_at=now,
        )
        session.add(rec)
        session.commit()
        return rec.id


def get_passenger_impact_history(limit: int = 20) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(PassengerImpactRecord).order_by(PassengerImpactRecord.id.desc()).limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "scenario_name": r.scenario_name,
                "train1_passengers": r.train1_passengers,
                "train2_passengers": r.train2_passengers,
                "total_passenger_minutes_lost": r.total_passenger_minutes_lost,
                "train1_passenger_minutes": r.train1_passenger_minutes,
                "train2_passenger_minutes": r.train2_passenger_minutes,
                "fairness_score": r.fairness_score,
                "assumption_label": r.assumption_label,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def log_what_if_result(
    scenario_name: str,
    params: Dict[str, Any],
    recommended_strategy: str,
    total_delay_min: float,
    baseline_delay_min: float,
    delay_delta_min: float,
    passenger_minutes_lost: int,
    conflicts_count: int,
) -> int:
    now = _utc_now()
    with SessionLocal() as session:
        rec = WhatIfResultRecord(
            scenario_name=scenario_name,
            parameters_json=json.dumps(params),
            recommended_strategy=recommended_strategy,
            total_delay_min=total_delay_min,
            baseline_delay_min=baseline_delay_min,
            delay_delta_min=delay_delta_min,
            passenger_minutes_lost=passenger_minutes_lost,
            conflicts_count=conflicts_count,
            created_at=now,
        )
        session.add(rec)
        session.commit()
        return rec.id


def get_what_if_history(limit: int = 20) -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = (
            session.execute(
                select(WhatIfResultRecord).order_by(WhatIfResultRecord.id.desc()).limit(limit)
            )
            .scalars()
            .all()
        )
        return [
            {
                "id": r.id,
                "scenario_name": r.scenario_name,
                "parameters": json.loads(r.parameters_json),
                "recommended_strategy": r.recommended_strategy,
                "total_delay_min": r.total_delay_min,
                "baseline_delay_min": r.baseline_delay_min,
                "delay_delta_min": r.delay_delta_min,
                "passenger_minutes_lost": r.passenger_minutes_lost,
                "conflicts_count": r.conflicts_count,
                "created_at": r.created_at,
            }
            for r in rows
        ]


def get_dashboard_summary() -> Dict[str, Any]:
    with SessionLocal() as session:
        stations_count = session.scalar(select(func.count()).select_from(Station)) or 0
        routes_count = session.scalar(select(func.count()).select_from(RailwayRoute)) or 0
        trains_count = session.scalar(select(func.count()).select_from(Train)) or 0
        simulations_count = session.scalar(select(func.count()).select_from(SimulationHistory)) or 0
        predictions_count = session.scalar(select(func.count()).select_from(DelayPredictionRecord)) or 0
        dna_count = session.scalar(select(func.count()).select_from(DelayDNARecord)) or 0
        recovery_plans_count = session.scalar(select(func.count()).select_from(RecoveryPlanRecord)) or 0
        what_if_count = session.scalar(select(func.count()).select_from(WhatIfResultRecord)) or 0
        active_incidents_count = (
            session.scalar(
                select(func.count()).select_from(Incident).where(Incident.status == "ACTIVE")
            )
            or 0
        )

        latest_sim = session.execute(
            select(SimulationHistory).order_by(SimulationHistory.id.desc()).limit(1)
        ).scalar_one_or_none()
        latest_pred = session.execute(
            select(DelayPredictionRecord).order_by(DelayPredictionRecord.id.desc()).limit(1)
        ).scalar_one_or_none()

        return {
            "counts": {
                "stations": stations_count,
                "railway_routes": routes_count,
                "trains": trains_count,
                "simulations": simulations_count,
                "predictions": predictions_count,
                "delay_dna_records": dna_count,
                "recovery_plans": recovery_plans_count,
                "what_if_runs": what_if_count,
                "active_incidents": active_incidents_count,
            },
            "latest_simulation": (
                {
                    "id": latest_sim.id,
                    "scenario_name": latest_sim.scenario_name,
                    "train1_delay_min": latest_sim.train1_delay_min,
                    "weather": latest_sim.weather,
                    "recommended_strategy": latest_sim.recommended_strategy,
                    "passenger_minutes_lost": latest_sim.passenger_minutes_lost,
                    "created_at": latest_sim.created_at,
                }
                if latest_sim
                else None
            ),
            "latest_prediction": (
                {
                    "id": latest_pred.id,
                    "train_id": latest_pred.train_id,
                    "station_code": latest_pred.station_code,
                    "predicted_next_delay_min": latest_pred.predicted_next_delay_min,
                    "weather_category": latest_pred.weather_category,
                    "created_at": latest_pred.created_at,
                }
                if latest_pred
                else None
            ),
            "database": get_db_info(),
        }


def create_incident(
    station_code: str,
    affected_segment: str,
    affected_trains: List[str],
    incident_type: str,
    severity: str,
    description: str,
    reported_by: str,
    suspends_recovery: bool,
) -> Dict[str, Any]:
    now = _utc_now()
    with SessionLocal() as session:
        inc = Incident(
            station_code=station_code,
            affected_segment=affected_segment,
            affected_trains_json=json.dumps(affected_trains),
            incident_type=incident_type,
            severity=severity,
            description=description,
            reported_by=reported_by,
            status="ACTIVE",
            human_assessment_required=1,
            suspends_recovery_suggestions=1 if suspends_recovery else 0,
            ml_model_used=0,
            created_at=now,
        )
        session.add(inc)
        session.commit()
        session.refresh(inc)
        return _incident_to_dict(inc)


def list_incidents() -> List[Dict[str, Any]]:
    with SessionLocal() as session:
        rows = session.execute(select(Incident).order_by(Incident.id.desc()).limit(30)).scalars().all()
        return [_incident_to_dict(r) for r in rows]


def resolve_incident(incident_id: int) -> Optional[Dict[str, Any]]:
    with SessionLocal() as session:
        inc = session.get(Incident, incident_id)
        if not inc:
            return None
        inc.status = "RESOLVED"
        session.commit()
        session.refresh(inc)
        return _incident_to_dict(inc)


def _incident_to_dict(row: Incident) -> Dict[str, Any]:
    return {
        "id": row.id,
        "station_code": row.station_code,
        "affected_segment": row.affected_segment,
        "affected_trains": json.loads(row.affected_trains_json),
        "incident_type": row.incident_type,
        "severity": row.severity,
        "description": row.description,
        "reported_by": row.reported_by,
        "status": row.status,
        "human_assessment_required": bool(row.human_assessment_required),
        "suspends_recovery_suggestions": bool(row.suspends_recovery_suggestions),
        "ml_model_used": bool(row.ml_model_used),
        "created_at": row.created_at,
    }


# --- User & Session Authentication CRUD ---


def create_user(
    full_name: str,
    email: str,
    mobile_number: str,
    state: str,
    password_hash: str,
) -> Dict[str, Any]:
    now = _utc_now()
    with SessionLocal() as session:
        user = User(
            full_name=full_name.strip(),
            email=email.strip().lower(),
            mobile_number=mobile_number.strip(),
            state=state.strip(),
            password_hash=password_hash,
            created_at=now,
        )
        session.add(user)
        session.commit()
        session.refresh(user)
        return _user_to_dict(user)


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    normalized_email = email.strip().lower()
    with SessionLocal() as session:
        user = session.execute(select(User).where(User.email == normalized_email)).scalar_one_or_none()
        return _user_to_dict(user) if user else None


def get_user_by_id(user_id: int) -> Optional[Dict[str, Any]]:
    with SessionLocal() as session:
        user = session.get(User, user_id)
        return _user_to_dict(user) if user else None


def update_user_password(user_id: int, new_password_hash: str) -> None:
    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user:
            user.password_hash = new_password_hash
        session.query(AuthSession).filter(AuthSession.user_id == user_id).delete()
        session.commit()


def create_session(user_id: int, token_hash: str, expires_at: str) -> None:
    now = _utc_now()
    with SessionLocal() as session:
        session.add(
            AuthSession(
                user_id=user_id,
                token_hash=token_hash,
                expires_at=expires_at,
                created_at=now,
            )
        )
        session.commit()


def get_session_user(token_hash: str) -> Optional[Dict[str, Any]]:
    now = _utc_now()
    with SessionLocal() as session:
        row = session.execute(
            select(User)
            .join(AuthSession, AuthSession.user_id == User.id)
            .where(AuthSession.token_hash == token_hash, AuthSession.expires_at > now)
        ).scalar_one_or_none()
        if not row:
            return None
        return {
            "id": row.id,
            "full_name": row.full_name,
            "email": row.email,
            "mobile_number": row.mobile_number,
            "state": row.state,
            "created_at": row.created_at,
        }


def delete_session(token_hash: str) -> None:
    with SessionLocal() as session:
        session.query(AuthSession).filter(AuthSession.token_hash == token_hash).delete()
        session.commit()


def _user_to_dict(u: User) -> Dict[str, Any]:
    return {
        "id": u.id,
        "full_name": u.full_name,
        "email": u.email,
        "mobile_number": u.mobile_number,
        "state": u.state,
        "password_hash": u.password_hash,
        "created_at": u.created_at,
    }
