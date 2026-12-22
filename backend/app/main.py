"""RAILGUARD AI - FastAPI Backend Application."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from .auth.security import generate_session_token, hash_password, hash_token, verify_password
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
    detect_conflicts,
    propagate_journey,
    run_full_simulation,
    validate_station,
    validate_train,
)

app = FastAPI(
    title="RAILGUARD AI — IGNITE 2026 API",
    description=(
        "Intelligent Railway Scheduling, Explainable Delay Prediction & Recovery Decision Support System. "
        "SIMULATION MODE — NOT LIVE RAILWAY DATA. Never predicts accidents."
    ),
    version="2.0.0",
)

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
allow_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins if allow_origins else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    db.init_db()
    m = ml_engine.metrics
    db.save_model_metadata(m.model_name, m.dataset_size, m.mae_min, m.rmse_min, m.r2_score)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "RAILGUARD AI",
        "version": "2.0.0",
        "data_mode": DATA_MODE_LABEL,
        "model_label": ml_engine.metrics.model_label,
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
    user = db.get_session_user(hash_token(token))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid. Please log in again.",
        )
    return user


@app.post("/api/auth/signup", response_model=UserPublic, status_code=status.HTTP_201_CREATED)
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


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest):
    user = db.get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email address or password.",
        )
    raw_token = generate_session_token()
    expires_at = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(timespec="seconds")
    db.create_session(user["id"], hash_token(raw_token), expires_at)
    public_user = UserPublic(**{k: user[k] for k in ("id", "full_name", "email", "mobile_number", "state", "created_at")})
    return AuthResponse(
        access_token=raw_token,
        token_type="bearer",
        user=public_user,
        message="Login successful.",
    )


@app.get("/api/auth/me", response_model=UserPublic)
def get_me(current_user: Dict = Depends(require_auth)):
    return UserPublic(**current_user)


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        db.delete_session(hash_token(token))
    return {"status": "ok", "message": "Logged out successfully."}


@app.post("/api/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    user = db.get_user_by_email(payload.email)
    if not user or user["mobile_number"] != payload.mobile_number:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and registered mobile number do not match our records.",
        )
    db.update_user_password(user["id"], hash_password(payload.new_password))
    return {"status": "ok", "message": "Password reset successful. Please log in with your new password."}


@app.get("/api/stations")
def list_stations(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "stations": db.get_stations()}


@app.get("/api/trains")
def list_trains(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "trains": db.get_trains()}


@app.get("/api/model/metrics", response_model=ModelMetricsResponse)
def get_model_metrics(_user: Dict = Depends(require_auth)):
    return ml_engine.metrics


@app.get("/api/model/features")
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


@app.post("/api/predict", response_model=PredictResponse)
@app.post("/api/explain", response_model=PredictResponse)
def predict_and_explain(req: PredictRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_train(req.train_id)
        validate_station(req.station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ml_engine.predict(req)


@app.post("/api/ripple", response_model=RippleResponse)
@app.post("/api/recovery", response_model=RippleResponse)
def compute_ripple_and_recovery(req: RippleRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_train(req.train_id)
        validate_station(req.start_station_code)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    journey, util_pct = propagate_journey(req)
    dna = build_delay_dna(req.train_id, req.start_station_code, req.weather_category, journey, [])
    total_prop = round(sum(p.predicted_delay_min for p in journey), 1)
    affected_count = sum(1 for p in journey if p.predicted_delay_min > 0.5)

    return RippleResponse(
        data_mode=DATA_MODE_LABEL,
        train_id=req.train_id,
        train_name=TRAINS[req.train_id]["name"],
        journey=journey,
        delay_dna=dna,
        total_propagated_delay_min=total_prop,
        affected_stations_count=affected_count,
        recovery_buffer_utilization_pct=util_pct,
    )


@app.post("/api/simulate", response_model=SimulateResponse)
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
    )
    return result


@app.post("/api/demo/fog-ripple", response_model=SimulateResponse)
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


@app.post("/api/conflicts", response_model=List[ConflictRecord])
def check_conflicts(req: SimulateRequest, _user: Dict = Depends(require_auth)):
    try:
        validate_station(req.train1_start_station)
        validate_station(req.train2_start_station)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    sim = run_full_simulation(req)
    return sim.conflicts


@app.post("/api/incident", response_model=IncidentResponse)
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


@app.get("/api/incidents", response_model=List[IncidentResponse])
def get_incidents(_user: Dict = Depends(require_auth)):
    return db.list_incidents()


@app.post("/api/incidents/{incident_id}/resolve", response_model=IncidentResponse)
def resolve_incident(incident_id: int, _user: Dict = Depends(require_auth)):
    updated = db.resolve_incident(incident_id)
    if not updated:
        raise HTTPException(status_code=404, detail="Incident not found")
    return updated


@app.get("/api/simulation/history")
def get_history(_user: Dict = Depends(require_auth)):
    return {"data_mode": DATA_MODE_LABEL, "history": db.get_simulation_history()}
