"""RAILGUARD AI - FastAPI Backend Application."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware

from .auth.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    hash_token,
    verify_password,
)
from .database import db
from .ml.engine import DATA_MODE_LABEL, FEATURE_COLUMNS, FEATURE_LABELS, ml_engine
from .schemas.models import (
    AuthResponse,
    ConflictRecord,
    ForgotPasswordRequest,
    IncidentCreateRequest,
    IncidentResponse,
    LoginRequest,
    ModelMetricsResponse,
    PassengerImpactSummary,
    PredictRequest,
    PredictResponse,
    RippleRequest,
    RippleResponse,
    SignupRequest,
    SimulateRequest,
    SimulateResponse,
    UserPublic,
)
from .simulation.corridor import (
    STATIONS,
    TRAINS,
    build_delay_dna,
    propagate_journey,
    run_full_simulation,
    validate_station,
    validate_train,
)
from .simulation.scheduler import (
    SmartScheduleRequest,
    SmartScheduleResponse,
    optimize_corridor_schedule,
)
from .simulation.multi_scheduler import (
    CORRIDOR_NAME,
    SIMULATION_DATA_LABEL,
    MultiTrainConflictResponse,
    MultiTrainCreateRequest,
    MultiTrainOptimizeRequest,
    MultiTrainOptimizeResponse,
    add_demo_train,
    apply_multi_schedule_to_twin,
    detect_multi_train_conflicts,
    get_applied_multi_schedule,
    get_latest_multi_schedule,
    list_demo_trains,
    optimize_multi_train_schedule,
    remove_demo_train,
    reset_demo_trains,
)

@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    m = ml_engine.metrics
    db.save_model_metadata(m.model_name, m.dataset_size, m.mae_min, m.rmse_min, m.r2_score)
    yield


app = FastAPI(
    title="RAILGUARD AI — IGNITE 2026 API",
    description=(
        "Intelligent Railway Scheduling, Explainable Delay Prediction & Recovery Decision Support System. "
        "SIMULATION MODE — NOT LIVE RAILWAY DATA. Never predicts accidents."
    ),
    version="2.1.0",
    lifespan=lifespan,
)

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "").strip()
if allowed_origins_env:
    allow_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]
else:
    allow_origins = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
        "*",
    ]

use_wildcard_origin = "*" in allow_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if use_wildcard_origin else allow_origins,
    allow_credentials=not use_wildcard_origin,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "service": "RAILGUARD AI",
        "version": "2.1.0",
        "data_mode": DATA_MODE_LABEL,
        "model_label": ml_engine.metrics.model_label,
        "database": db.get_db_info(),
        "stations_count": len(STATIONS),
        "trains_count": len(TRAINS),
    }


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )
    return authorization.split(" ", 1)[1].strip()


def require_auth(authorization: Optional[str] = Header(default=None)) -> Dict:
    token = _extract_bearer_token(authorization)
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired JWT token. Please log in again.",
        )
    user = db.get_session_user(hash_token(token))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or revoked. Please log in again.",
        )
    return user


# --- Authentication Endpoints ---


@app.post("/api/auth/signup", response_model=UserPublic, status_code=status.HTTP_201_CREATED, tags=["Auth"])
def signup(payload: SignupRequest):
    existing = db.get_user_by_email(payload.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )
    pw_hash = hash_password(payload.password)
    user = db.create_user(
        full_name=payload.full_name,
        email=payload.email,
        mobile_number=payload.mobile_number,
        state=payload.state,
        password_hash=pw_hash,
    )
    return UserPublic(**{k: user[k] for k in ("id", "full_name", "email", "mobile_number", "state", "created_at")})


@app.post("/api/auth/login", response_model=AuthResponse, tags=["Auth"])
def login(payload: LoginRequest):
    user = db.get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )
    jwt_token, expires_at = create_access_token(
        subject=user["id"],
        extra_claims={"email": user["email"], "name": user["full_name"]},
    )
    db.create_session(user["id"], hash_token(jwt_token), expires_at)
    public_user = UserPublic(**{k: user[k] for k in ("id", "full_name", "email", "mobile_number", "state", "created_at")})
    return AuthResponse(
        access_token=jwt_token,
        token_type="bearer",
        user=public_user,
        message="Login successful.",
    )


@app.get("/api/auth/me", response_model=UserPublic, tags=["Auth"])
def get_me(current_user: Dict = Depends(require_auth)):
    return UserPublic(**current_user)


@app.post("/api/auth/logout", tags=["Auth"])
def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        db.delete_session(hash_token(token))
    return {"status": "ok", "message": "Logged out successfully."}


@app.post("/api/auth/forgot-password", tags=["Auth"])
def forgot_password(payload: ForgotPasswordRequest):
    user = db.get_user_by_email(payload.email)
    if not user or user["mobile_number"] != payload.mobile_number:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and registered mobile number do not match our records.",
        )
    db.update_user_password(user["id"], hash_password(payload.new_password))
    return {"status": "ok", "message": "Password reset successful. Please log in with your new password."}


# --- Corridor Reference APIs ---


@app.get("/api/stations", tags=["Corridor"])
def list_stations(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "stations": db.get_stations()}


@app.get("/api/stations/{station_code}", tags=["Corridor"])
def get_station(station_code: str, _user: Dict = Depends(require_auth)):
    station = db.get_station_by_code(station_code)
    if not station:
        raise HTTPException(status_code=404, detail=f"Station '{station_code}' not found.")
    return {"data_mode": DATA_MODE_LABEL, "station": station}


@app.get("/api/trains", tags=["Corridor"])
def list_trains(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "trains": db.get_trains()}


@app.get("/api/trains/search", tags=["Corridor"])
def search_trains_endpoint(
    q: str = Query(default="", description="Train number, name, ID, or service type"),
    _user: Dict = Depends(require_auth),
):
    results = db.search_trains(q) if q.strip() else db.get_trains()
    return {"data_mode": DATA_MODE_LABEL, "query": q, "count": len(results), "trains": results}


@app.get("/api/trains/{train_id}", tags=["Corridor"])
def get_train(train_id: str, _user: Dict = Depends(require_auth)):
    train = db.get_train_by_id(train_id)
    if not train:
        raise HTTPException(status_code=404, detail=f"Train '{train_id}' not found.")
    return {
        "data_mode": DATA_MODE_LABEL,
        "train": train,
        "schedule": db.get_routes(train_id=train_id),
    }


@app.get("/api/trains/{train_id}/route", tags=["Corridor"])
def get_train_route(train_id: str, _user: Dict = Depends(require_auth)):
    train = db.get_train_by_id(train_id)
    if not train:
        raise HTTPException(status_code=404, detail=f"Train '{train_id}' not found.")
    return {
        "data_mode": DATA_MODE_LABEL,
        "train": train,
        "railway_routes": db.get_railway_routes(),
        "stations": db.get_routes(train_id=train_id),
    }


@app.get("/api/trains/{train_id}/tracking", tags=["Tracking"])
def get_train_tracking(
    train_id: str,
    start_station_code: str = Query(default="DVD"),
    initial_delay_min: float = Query(default=25.0, ge=0, le=240),
    weather_category: str = Query(default="Fog"),
    rainfall_mm: float = Query(default=5.0, ge=0, le=200),
    fog_severity: float = Query(default=0.85, ge=0, le=1.0),
    step_index: Optional[int] = Query(default=None, ge=0, le=7),
    segment_progress: float = Query(default=0.0, ge=0.0, le=1.0),
    persist: bool = Query(default=True),
    _user: Dict = Depends(require_auth),
):
    train = db.get_train_by_id(train_id)
    if not train:
        raise HTTPException(status_code=404, detail=f"Train '{train_id}' not found.")
    try:
        validate_train(train_id)
        validate_station(start_station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if weather_category not in {"Clear", "Rain", "Fog", "Storm"}:
        raise HTTPException(status_code=400, detail="Invalid weather_category.")

    ripple_req = RippleRequest(
        train_id=train_id,
        start_station_code=start_station_code,
        initial_delay_min=initial_delay_min,
        weather_category=weather_category,  # type: ignore[arg-type]
        rainfall_mm=rainfall_mm,
        fog_severity=fog_severity,
    )
    journey, util_pct = propagate_journey(ripple_req)
    stations_db = {s["code"]: s for s in db.get_stations()}

    enriched_route = []
    for pt in journey:
        st_meta = stations_db.get(pt.station_code, {})
        enriched_route.append(
            {
                **pt.model_dump(),
                "latitude": st_meta.get("latitude"),
                "longitude": st_meta.get("longitude"),
                "platforms": st_meta.get("platforms"),
                "has_loop": st_meta.get("has_loop"),
            }
        )

    origin_idx = next((i for i, p in enumerate(enriched_route) if p["station_code"] == start_station_code), 0)
    curr_idx = step_index if step_index is not None else origin_idx
    curr_idx = max(0, min(len(enriched_route) - 1, curr_idx))

    prev_st = enriched_route[curr_idx - 1] if curr_idx > 0 else None
    curr_st = enriched_route[curr_idx]
    next_st = enriched_route[curr_idx + 1] if curr_idx < len(enriched_route) - 1 else None
    total_km = enriched_route[-1]["distance_km"] or 201

    # Interpolated position between current station and next station along route coordinates
    seg_prog = 0.0 if next_st is None else max(0.0, min(1.0, float(segment_progress)))
    curr_lat = float(curr_st["latitude"] or 17.6868)
    curr_lng = float(curr_st["longitude"] or 83.1497)
    if next_st is not None and next_st.get("latitude") is not None and next_st.get("longitude") is not None:
        interp_lat = round(curr_lat + (float(next_st["latitude"]) - curr_lat) * seg_prog, 6)
        interp_lng = round(curr_lng + (float(next_st["longitude"]) - curr_lng) * seg_prog, 6)
        interp_km = round(
            float(curr_st["distance_km"]) + (float(next_st["distance_km"]) - float(curr_st["distance_km"])) * seg_prog,
            1,
        )
        interp_delay = round(
            float(curr_st["predicted_delay_min"])
            + (float(next_st["predicted_delay_min"]) - float(curr_st["predicted_delay_min"])) * seg_prog,
            1,
        )
        between_label = f"{curr_st['station_code']} → {next_st['station_code']}"
    else:
        interp_lat = round(curr_lat, 6)
        interp_lng = round(curr_lng, 6)
        interp_km = float(curr_st["distance_km"])
        interp_delay = round(float(curr_st["predicted_delay_min"]), 1)
        between_label = f"{curr_st['station_code']} (Terminal)"

    progress_pct = round(min(100.0, max(0.0, (interp_km / total_km) * 100.0)), 1)

    if curr_idx == len(enriched_route) - 1:
        movement_status = "Arrived at Destination (Simulated)"
    elif interp_delay >= 20:
        movement_status = "Running Heavily Delayed (Simulated)"
    elif interp_delay > 2:
        movement_status = "Running Delayed (Simulated)"
    else:
        movement_status = "Running On Time (Simulated)"

    assumed_pax = int(train.get("assumed_passengers") or 1000)
    pax_minutes_lost = int(round(assumed_pax * max(0.0, interp_delay)))
    passenger_impact_estimate = {
        "assumed_passengers": assumed_pax,
        "current_delay_min": interp_delay,
        "passenger_minutes_lost": pax_minutes_lost,
        "severity": "High" if pax_minutes_lost >= 20000 else "Moderate" if pax_minutes_lost >= 5000 else "Low",
        "assumption_note": "Synthetic passenger load estimate for simulation comparison only.",
    }

    tracking_mode = "SIMULATION MODE — NOT LIVE INDIAN RAILWAYS GPS"

    if persist:
        db.log_train_tracking(
            train_id=train_id,
            station_code=curr_st["station_code"],
            previous_station_code=prev_st["station_code"] if prev_st else None,
            next_station_code=next_st["station_code"] if next_st else None,
            latitude=interp_lat,
            longitude=interp_lng,
            progress_pct=progress_pct,
            delay_min=interp_delay,
            movement_status=movement_status,
            tracking_mode=tracking_mode,
        )

    simulated_timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")

    return {
        "data_mode": DATA_MODE_LABEL,
        "tracking_mode": tracking_mode,
        "live_gps_available": False,
        "simulated_timestamp": simulated_timestamp,
        "coordinate_source": "Approximate station geographic coordinates (simulation corridor visualization)",
        "start_station_code": start_station_code,
        "train": train,
        "current_index": curr_idx,
        "segment_progress": round(seg_prog, 3),
        "progress_pct": progress_pct,
        "distance_covered_km": interp_km,
        "total_distance_km": total_km,
        "movement_status": movement_status,
        "train_position": {
            "latitude": interp_lat,
            "longitude": interp_lng,
            "distance_km": interp_km,
            "delay_min": interp_delay,
            "segment_progress": round(seg_prog, 3),
            "between_stations": between_label,
        },
        "passenger_impact_estimate": passenger_impact_estimate,
        "previous_station": prev_st,
        "current_station": curr_st,
        "next_station": next_st,
        "destination_station": enriched_route[-1],
        "recovery_buffer_utilization_pct": util_pct,
        "total_delay_absorbed_min": round(sum(float(p["recovery_amount_min"]) for p in enriched_route), 1),
        "recovery_stations_count": sum(1 for p in enriched_route if float(p["recovery_amount_min"]) > 0),
        "recovery_stations_total": len(enriched_route),
        "route": enriched_route,
    }


@app.post("/api/trains/{train_id}/simulate-step", tags=["Tracking"])
def simulate_train_step(
    train_id: str,
    start_station_code: str = Query(default="DVD"),
    initial_delay_min: float = Query(default=25.0, ge=0, le=240),
    weather_category: str = Query(default="Fog"),
    rainfall_mm: float = Query(default=5.0, ge=0, le=200),
    fog_severity: float = Query(default=0.85, ge=0, le=1.0),
    step_index: int = Query(default=0, ge=0, le=7),
    segment_progress: float = Query(default=0.0, ge=0.0, le=1.0),
    persist: bool = Query(default=True),
    _user: Dict = Depends(require_auth),
):
    """Advance and persist a simulated train movement step along the corridor."""
    return get_train_tracking(
        train_id=train_id,
        start_station_code=start_station_code,
        initial_delay_min=initial_delay_min,
        weather_category=weather_category,
        rainfall_mm=rainfall_mm,
        fog_severity=fog_severity,
        step_index=step_index,
        segment_progress=segment_progress,
        persist=persist,
        _user=_user,
    )


@app.get("/api/trains/{train_id}/tracking/history", tags=["Tracking"])
def get_train_tracking_history_endpoint(
    train_id: str,
    limit: int = Query(default=20, ge=1, le=100),
    _user: Dict = Depends(require_auth),
):
    train = db.get_train_by_id(train_id)
    if not train:
        raise HTTPException(status_code=404, detail=f"Train '{train_id}' not found.")
    return {
        "data_mode": DATA_MODE_LABEL,
        "train_id": train_id,
        "history": db.get_train_tracking_history(train_id, limit=limit),
    }


@app.get("/api/routes", tags=["Corridor"])
def list_routes(
    train_id: Optional[str] = Query(default=None),
    _user: Dict = Depends(require_auth),
):
    return {
        "data_mode": DATA_MODE_LABEL,
        "railway_routes": db.get_railway_routes(),
        "routes": db.get_routes(train_id=train_id),
    }


# --- Dashboard Summary ---


@app.get("/api/dashboard/summary", tags=["Dashboard"])
def dashboard_summary(_user: Dict = Depends(require_auth)):
    summary = db.get_dashboard_summary()
    return {
        "data_mode": DATA_MODE_LABEL,
        "model_label": ml_engine.metrics.model_label,
        "model_metrics": {
            "model_name": ml_engine.metrics.model_name,
            "mae_min": ml_engine.metrics.mae_min,
            "rmse_min": ml_engine.metrics.rmse_min,
            "r2_score": ml_engine.metrics.r2_score,
            "dataset_size": ml_engine.metrics.dataset_size,
        },
        **summary,
    }


# --- ML Model & Explainability ---


@app.get("/api/model/metrics", response_model=ModelMetricsResponse, tags=["ML"])
def get_model_metrics(_user: Dict = Depends(require_auth)):
    return ml_engine.metrics


@app.get("/api/model/validation", tags=["ML"])
def get_model_validation(_user: Dict = Depends(require_auth)):
    return {
        "data_mode": DATA_MODE_LABEL,
        "model_label": ml_engine.metrics.model_label,
        "validation": ml_engine.validation_report,
    }


@app.get("/api/model/features", tags=["ML"])
def get_model_features(_user: Dict = Depends(require_auth)):
    return {
        "model_label": ml_engine.metrics.model_label,
        "features": [
            {
                "key": col,
                "label": FEATURE_LABELS[col],
                "importance_pct": ml_engine.metrics.feature_importances.get(FEATURE_LABELS[col], 0.0),
            }
            for col in FEATURE_COLUMNS
        ],
    }


@app.post("/api/predict", response_model=PredictResponse, tags=["ML"])
@app.post("/api/explain", response_model=PredictResponse, tags=["ML"])
def predict_and_explain(req: PredictRequest, current_user: Dict = Depends(require_auth)):
    try:
        validate_train(req.train_id)
        validate_station(req.station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    res = ml_engine.predict(req)
    db.log_prediction_record(
        train_id=req.train_id,
        station_code=req.station_code,
        previous_delay_min=req.previous_delay_min,
        weather_category=req.weather_category,
        rainfall_mm=req.rainfall_mm,
        fog_severity=req.fog_severity,
        predicted_next_delay_min=res.predicted_next_delay_min,
        delay_change_min=res.delay_change_min,
        uncertainty_std_min=res.uncertainty_std_min,
        ci_low_min=res.confidence_interval_min[0],
        ci_high_min=res.confidence_interval_min[1],
        model_name=res.model_name,
        user_id=current_user["id"],
    )
    return res


@app.get("/api/predictions/history", tags=["ML"])
def prediction_history(limit: int = Query(default=25, ge=1, le=100), _user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_prediction_history(limit=limit)}


# --- Propagation, Delay DNA, Simulation & Recovery ---


@app.post("/api/ripple", response_model=RippleResponse, tags=["Simulation"])
@app.post("/api/recovery", response_model=RippleResponse, tags=["Simulation"])
def compute_ripple_and_recovery(req: RippleRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_train(req.train_id)
        validate_station(req.start_station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    journey, util_pct = propagate_journey(req)
    dna = build_delay_dna(req.train_id, req.start_station_code, req.weather_category, journey, [])
    total_prop = round(sum(p.predicted_delay_min for p in journey), 1)
    total_absorbed = round(sum(p.recovery_amount_min for p in journey), 1)
    rec_count = sum(1 for p in journey if p.recovery_amount_min > 0)
    affected_count = sum(1 for p in journey if p.predicted_delay_min > 0.5)

    db.log_delay_dna_record(
        fingerprint_id=dna.fingerprint_id,
        train_id=req.train_id,
        original_delay_source=dna.original_delay_source,
        weather_category=req.weather_category,
        propagation_intensity_score=dna.propagation_intensity_score,
        total_accumulated_delay_min=dna.total_accumulated_delay_min,
        bottlenecks=dna.major_bottlenecks,
        recovery_stations=dna.recovery_stations,
    )

    return RippleResponse(
        data_mode=DATA_MODE_LABEL,
        train_id=req.train_id,
        train_name=TRAINS[req.train_id]["name"],
        journey=journey,
        delay_dna=dna,
        total_propagated_delay_min=total_prop,
        total_delay_absorbed_min=total_absorbed,
        recovery_stations_count=rec_count,
        recovery_stations_total=len(journey),
        affected_stations_count=affected_count,
        recovery_buffer_utilization_pct=util_pct,
    )


@app.get("/api/delay-dna/history", tags=["Simulation"])
def delay_dna_history(limit: int = Query(default=20, ge=1, le=100), _user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_delay_dna_history(limit=limit)}


@app.post("/api/simulate", response_model=SimulateResponse, tags=["Simulation"])
def simulate_digital_twin(req: SimulateRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_station(req.train1_start_station)
        validate_station(req.train2_start_station)
        validate_station(req.custom_hold_station)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    active_incidents = [i for i in db.list_incidents() if i["status"] == "ACTIVE"]
    result = run_full_simulation(req, active_incidents_count=len(active_incidents))

    best = next((s for s in result.strategies if s.recommended_in_simulation), result.strategies[0])
    db.log_simulation_run(
        scenario_name=req.scenario_name,
        params=req.model_dump(),
        recommended_strategy=best.strategy_name,
        total_delay=best.total_propagated_delay_min,
        pax_minutes=best.passenger_minutes_lost,
        conflicts_count=len(result.conflicts),
        train1_delay=req.train1_initial_delay_min,
        weather=req.weather_category,
        strategies=[s.model_dump() for s in result.strategies],
        passenger_impact=result.passenger_impact.model_dump(),
    )
    db.log_delay_dna_record(
        fingerprint_id=result.delay_dna.fingerprint_id,
        train_id="12727_GODAVARI_EXP",
        original_delay_source=result.delay_dna.original_delay_source,
        weather_category=req.weather_category,
        propagation_intensity_score=result.delay_dna.propagation_intensity_score,
        total_accumulated_delay_min=result.delay_dna.total_accumulated_delay_min,
        bottlenecks=result.delay_dna.major_bottlenecks,
        recovery_stations=result.delay_dna.recovery_stations,
    )
    return result


@app.post("/api/demo/fog-ripple", response_model=SimulateResponse, tags=["Simulation"])
def run_fog_ripple_demo(current_user: Dict = Depends(require_auth)):
    demo_req = SimulateRequest(
        scenario_name="OPERATION: THE FOG RIPPLE",
        train1_start_station="DVD",
        train1_initial_delay_min=25.0,
        train1_passengers=1200,
        train2_start_station="VSKP",
        train2_initial_delay_min=6.0,
        train2_passengers=850,
        weather_category="Fog",
        rainfall_mm=5.0,
        fog_severity=0.85,
        time_of_travel="Morning",
        day_of_week="Weekday",
    )
    return simulate_digital_twin(demo_req, current_user)


@app.post("/api/what-if", response_model=SimulateResponse, tags=["Simulation"])
def run_what_if_simulation(req: SimulateRequest, current_user: Dict = Depends(require_auth)):
    result = simulate_digital_twin(req, current_user)
    best = next((s for s in result.strategies if s.recommended_in_simulation), result.strategies[0])
    baseline_delay = result.baseline_train1_journey[-1].predicted_delay_min
    total_delay = best.total_propagated_delay_min
    db.log_what_if_result(
        scenario_name=req.scenario_name,
        params=req.model_dump(),
        recommended_strategy=best.strategy_name,
        total_delay_min=total_delay,
        baseline_delay_min=baseline_delay,
        delay_delta_min=round(total_delay - baseline_delay, 1),
        passenger_minutes_lost=best.passenger_minutes_lost,
        conflicts_count=len(result.conflicts),
    )
    return result


@app.get("/api/what-if/history", tags=["Simulation"])
def what_if_history(limit: int = Query(default=20, ge=1, le=100), _user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_what_if_history(limit=limit)}


@app.get("/api/recovery/plans", tags=["Recovery"])
def list_recovery_plans(limit: int = Query(default=25, ge=1, le=100), _user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "plans": db.get_recovery_plans(limit=limit)}


@app.post("/api/passenger-impact", response_model=PassengerImpactSummary, tags=["Passenger Impact"])
def calculate_passenger_impact(req: SimulateRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_station(req.train1_start_station)
        validate_station(req.train2_start_station)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    sim = run_full_simulation(req)
    pax = sim.passenger_impact
    db.log_passenger_impact_record(
        scenario_name=req.scenario_name,
        train1_passengers=req.train1_passengers,
        train2_passengers=req.train2_passengers,
        total_passenger_minutes_lost=pax.total_passenger_minutes_lost,
        train1_passenger_minutes=pax.train1_passenger_minutes,
        train2_passenger_minutes=pax.train2_passenger_minutes,
        fairness_score=pax.fairness_score,
        assumption_label=pax.assumption_label,
    )
    return pax


@app.get("/api/passenger-impact/history", tags=["Passenger Impact"])
def passenger_impact_history(limit: int = Query(default=20, ge=1, le=100), _user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_passenger_impact_history(limit=limit)}


@app.post("/api/conflicts", response_model=List[ConflictRecord], tags=["Conflicts"])
def check_conflicts(req: SimulateRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_station(req.train1_start_station)
        validate_station(req.train2_start_station)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    sim = run_full_simulation(req)
    return sim.conflicts


@app.post("/api/smart-schedule/optimize", response_model=SmartScheduleResponse, tags=["Smart Scheduling"])
def run_smart_schedule_optimization(req: SmartScheduleRequest, _user: Dict = Depends(require_auth)):
    """Compute delay-aware, weather-bounded, multi-train smart scheduling recommendations."""
    try:
        validate_station(req.train1_start_station)
        validate_station(req.train2_start_station)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return optimize_corridor_schedule(req)


# --- Multi-Train Smart Scheduling (20 Configurable Simulated Trains) ---


@app.get("/api/smart-schedule/multi/trains", tags=["Smart Scheduling"])
def get_multi_train_dataset(
    weather_category: str = Query(default="Fog"),
    rainfall_mm: float = Query(default=5.0, ge=0, le=200),
    fog_severity: float = Query(default=0.85, ge=0, le=1.0),
    _user: Dict = Depends(require_auth),
):
    """Return all configured simulated corridor trains (default: 20 Indian Railways-style demo services)."""
    trains = list_demo_trains(
        weather_category=weather_category,  # type: ignore[arg-type]
        rainfall_mm=rainfall_mm,
        fog_severity=fog_severity,
    )
    return {
        "data_mode": SIMULATION_DATA_LABEL,
        "corridor": CORRIDOR_NAME,
        "count": len(trains),
        "trains": trains,
    }


@app.post("/api/smart-schedule/multi/trains", status_code=201, tags=["Smart Scheduling"])
def create_multi_train(req: MultiTrainCreateRequest, _user: Dict = Depends(require_auth)):
    """Add a new simulated train to the configurable multi-train scheduling dataset."""
    try:
        train = add_demo_train(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"data_mode": SIMULATION_DATA_LABEL, "train": train}


@app.delete("/api/smart-schedule/multi/trains/{train_id}", tags=["Smart Scheduling"])
def delete_multi_train(train_id: str, _user: Dict = Depends(require_auth)):
    """Remove a train from the configurable multi-train scheduling dataset (minimum 2 kept)."""
    try:
        result = remove_demo_train(train_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"data_mode": SIMULATION_DATA_LABEL, **result}


@app.post("/api/smart-schedule/multi/trains/reset", tags=["Smart Scheduling"])
def reset_multi_trains(_user: Dict = Depends(require_auth)):
    """Reset the configurable dataset back to the 20 default demo trains."""
    trains = reset_demo_trains()
    return {"data_mode": SIMULATION_DATA_LABEL, "count": len(trains), "trains": trains}


@app.post("/api/smart-schedule/multi/conflicts", response_model=MultiTrainConflictResponse, tags=["Smart Scheduling"])
def check_multi_train_conflicts(req: MultiTrainOptimizeRequest, _user: Dict = Depends(require_auth)):
    """Detect baseline station occupancy and headway separation conflicts across selected trains."""
    try:
        return detect_multi_train_conflicts(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/smart-schedule/multi/optimize", response_model=MultiTrainOptimizeResponse, tags=["Smart Scheduling"])
def run_multi_train_optimization(req: MultiTrainOptimizeRequest, _user: Dict = Depends(require_auth)):
    """Simultaneously optimize 2 to 20+ simulated corridor trains."""
    try:
        return optimize_multi_train_schedule(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/smart-schedule/multi/latest", tags=["Smart Scheduling"])
def get_latest_multi_train_result(_user: Dict = Depends(require_auth)):
    """Return the latest optimized and applied multi-train schedules for comparison / Digital Twin sync."""
    latest = get_latest_multi_schedule()
    applied = get_applied_multi_schedule()
    return {
        "data_mode": SIMULATION_DATA_LABEL,
        "has_latest": latest is not None,
        "has_applied": applied is not None,
        "latest": latest.model_dump() if latest else None,
        "applied": applied.model_dump() if applied else None,
    }


@app.post("/api/smart-schedule/multi/apply", tags=["Smart Scheduling"])
def apply_multi_train_schedule(_user: Dict = Depends(require_auth)):
    """Apply the latest optimized multi-train schedule to the active Railway Digital Twin state."""
    try:
        return apply_multi_schedule_to_twin()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/incident", response_model=IncidentResponse, tags=["Incidents"])
def report_incident(payload: IncidentCreateRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_station(payload.station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    idx = [s["code"] for s in STATIONS].index(payload.station_code)
    next_code = STATIONS[idx + 1]["code"] if idx < len(STATIONS) - 1 else payload.station_code
    segment = f"{payload.station_code} -> {next_code}" if next_code != payload.station_code else f"{payload.station_code} Terminal"
    suspends = payload.severity in {"CRITICAL", "HIGH"}

    return db.create_incident(
        station_code=payload.station_code,
        affected_segment=segment,
        affected_trains=["12727 Godavari Express (Simulated)", "17240 VSKP-RJY Passenger (Simulated)"],
        incident_type=payload.incident_type,
        severity=payload.severity,
        description=payload.description,
        reported_by=payload.reported_by,
        suspends_recovery=suspends,
    )


@app.get("/api/incidents", response_model=List[IncidentResponse], tags=["Incidents"])
def get_incidents(_user: Dict = Depends(require_auth)):
    return db.list_incidents()


@app.post("/api/incidents/{incident_id}/resolve", response_model=IncidentResponse, tags=["Incidents"])
def resolve_incident(incident_id: int, _user: Dict = Depends(require_auth)):
    updated = db.resolve_incident(incident_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Incident not found")
    return updated


@app.get("/api/simulation/history", tags=["Simulation"])
def get_history(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_simulation_history()}
