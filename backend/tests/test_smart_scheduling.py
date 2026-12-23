"""Unit & integration tests for RailGuard AI Smart Scheduling optimizer."""

from __future__ import annotations

import uuid
from fastapi.testclient import TestClient

from app.database import db
from app.main import app
from app.simulation.scheduler import SmartScheduleRequest, optimize_corridor_schedule

db.init_db()
client = TestClient(app)


def _auth_headers() -> dict:
    email = f"sched_{uuid.uuid4().hex[:8]}@railguard.test"
    res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Schedule Tester",
            "email": email,
            "mobile_number": "9876543210",
            "state": "Andhra Pradesh",
            "password": "RailGuard@123",
            "confirm_password": "RailGuard@123",
        },
    )
    assert res.status_code == 201
    login = client.post("/api/auth/login", json={"email": email, "password": "RailGuard@123"})
    assert login.status_code == 200
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_smart_schedule_requires_auth():
    assert client.post("/api/smart-schedule/optimize", json={}).status_code == 401


def test_smart_schedule_endpoint_fog_scenario():
    headers = _auth_headers()
    res = client.post(
        "/api/smart-schedule/optimize",
        headers=headers,
        json={
            "train1_start_station": "AKP",
            "train1_initial_delay_min": 25.0,
            "train2_start_station": "VSKP",
            "train2_initial_delay_min": 6.0,
            "weather_category": "Fog",
            "fog_severity": 0.85,
            "priority_policy": "BALANCED_FAIRNESS",
            "allow_departure_shift": True,
            "allow_halt_optimization": True,
            "allow_buffer_optimization": True,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert "SIMULATION MODE" in body["data_mode"]
    assert len(body["station_comparison"]) == 8
    assert len(body["original_train1_journey"]) == 8
    assert len(body["optimized_train1_journey"]) == 8
    assert body["score_optimized"] >= body["score_original"]
    assert body["total_delay_optimized_min"] <= body["total_delay_original_min"]
    assert len(body["recommendations"]) >= 1
    assert len(body["limitations"]) >= 1
    assert body["recommended_apply_params"]["train1_start_station"] == "AKP"


def test_smart_schedule_clear_weather_improves_recovery():
    result = optimize_corridor_schedule(
        SmartScheduleRequest(
            train1_start_station="AKP",
            train1_initial_delay_min=25.0,
            weather_category="Clear",
            rainfall_mm=0.0,
            fog_severity=0.0,
            priority_policy="EXPRESS_FIRST",
            allow_halt_optimization=True,
            allow_buffer_optimization=True,
        )
    )
    assert result.optimization_applied is True
    assert result.train1_summary.optimized_dest_delay_min < result.train1_summary.original_dest_delay_min
    assert result.train1_summary.optimized_absorbed_min >= result.train1_summary.original_absorbed_min
    assert result.passenger_minutes_optimized <= result.passenger_minutes_original


def test_smart_schedule_rejects_invalid_station():
    headers = _auth_headers()
    res = client.post(
        "/api/smart-schedule/optimize",
        headers=headers,
        json={"train1_start_station": "NOPE"},
    )
    assert res.status_code == 400


def test_smart_schedule_respects_disabled_optimizations():
    result = optimize_corridor_schedule(
        SmartScheduleRequest(
            train1_start_station="DVD",
            train1_initial_delay_min=15.0,
            weather_category="Clear",
            fog_severity=0.0,
            priority_policy="BALANCED_FAIRNESS",
            allow_departure_shift=False,
            allow_halt_optimization=False,
            allow_buffer_optimization=False,
        )
    )
    assert result.optimization_applied is False
    assert result.total_delay_optimized_min == result.total_delay_original_min
    assert result.recommended_apply_params.recovery_buffer_multiplier == 1.0
    assert result.recommended_apply_params.halt_duration_delta_min == 0.0
