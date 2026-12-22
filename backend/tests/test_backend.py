"""Comprehensive pytest suite for RAILGUARD AI backend & authentication."""

import uuid
from fastapi.testclient import TestClient

from app.database import db
from app.main import app

db.init_db()
client = TestClient(app)


def _create_authenticated_headers() -> dict:
    email = f"controller_{uuid.uuid4().hex[:8]}@railguard.test"
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Test Controller",
            "email": email,
            "mobile_number": "9876543210",
            "state": "Andhra Pradesh",
            "password": "RailGuard@123",
            "confirm_password": "RailGuard@123",
        },
    )
    assert signup_res.status_code == 201

    login_res = client.post(
        "/api/auth/login",
        json={"email": email, "password": "RailGuard@123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, email


def test_protected_routes_require_auth():
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/stations").status_code == 401
    assert client.post("/api/demo/fog-ripple").status_code == 401
    assert client.get("/api/incidents").status_code == 401


def test_auth_signup_duplicate_login_forgot_and_logout():
    email = f"user_{uuid.uuid4().hex[:8]}@railguard.test"
    payload = {
        "full_name": "Asha Kiran",
        "email": email,
        "mobile_number": "9123456789",
        "state": "Telangana",
        "password": "SecurePass1",
        "confirm_password": "SecurePass1",
    }
    res1 = client.post("/api/auth/signup", json=payload)
    assert res1.status_code == 201
    assert "password" not in res1.json()

    # Duplicate email rejected
    res_dup = client.post("/api/auth/signup", json=payload)
    assert res_dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post("/api/auth/login", json={"email": email, "password": "WrongPassword1"})
    assert bad_login.status_code == 401

    # Valid login
    good_login = client.post("/api/auth/login", json={"email": email, "password": "SecurePass1"})
    assert good_login.status_code == 200
    token = good_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == email

    # Logout revokes token
    out_res = client.post("/api/auth/logout", headers=headers)
    assert out_res.status_code == 200
    assert client.get("/api/auth/me", headers=headers).status_code == 401

    # Forgot password resets credentials
    reset_res = client.post(
        "/api/auth/forgot-password",
        json={
            "email": email,
            "mobile_number": "9123456789",
            "new_password": "NewSecure2",
            "confirm_password": "NewSecure2",
        },
    )
    assert reset_res.status_code == 200

    new_login = client.post("/api/auth/login", json={"email": email, "password": "NewSecure2"})
    assert new_login.status_code == 200


def test_health_stations_and_trains():
    headers, _ = _create_authenticated_headers()
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["data_mode"] == "SIMULATION MODE — NOT LIVE RAILWAY DATA"

    st = client.get("/api/stations", headers=headers)
    assert st.status_code == 200
    assert len(st.json()["stations"]) == 8

    tr = client.get("/api/trains", headers=headers)
    assert tr.status_code == 200
    assert len(tr.json()["trains"]) == 2


def test_model_metrics_and_features():
    headers, _ = _create_authenticated_headers()
    m = client.get("/api/model/metrics", headers=headers)
    assert m.status_code == 200
    body = m.json()
    assert body["dataset_size"] == 2000
    assert body["r2_score"] > 0.75
    assert body["mae_min"] < body["baseline_dummy_mae_min"]

    f = client.get("/api/model/features", headers=headers)
    assert f.status_code == 200
    assert len(f.json()["features"]) == 10


def test_predict_explain_and_validation():
    headers, _ = _create_authenticated_headers()
    res = client.post(
        "/api/predict",
        headers=headers,
        json={
            "train_id": "12727_GODAVARI_EXP",
            "station_code": "DVD",
            "previous_delay_min": 25,
            "weather_category": "Fog",
            "rainfall_mm": 0,
            "fog_severity": 0.85,
            "scheduled_travel_time_min": 18,
            "actual_simulated_travel_time_min": 24,
            "halt_duration_min": 2,
            "recovery_buffer_min": 1.8,
            "time_of_travel": "Morning",
            "day_of_week": "Weekday",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["predicted_next_delay_min"] >= 0
    assert len(body["contributing_factors"]) == 11

    bad_station = client.post(
        "/api/predict",
        headers=headers,
        json={"train_id": "12727_GODAVARI_EXP", "station_code": "INVALID"},
    )
    assert bad_station.status_code == 400


def test_ripple_recovery_and_dna():
    headers, _ = _create_authenticated_headers()
    res = client.post(
        "/api/ripple",
        headers=headers,
        json={
            "train_id": "12727_GODAVARI_EXP",
            "start_station_code": "DVD",
            "initial_delay_min": 25,
            "weather_category": "Fog",
            "fog_severity": 0.8,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert len(body["journey"]) == 8
    assert body["delay_dna"]["fingerprint_id"].startswith("DNA-")


def test_simulate_arena_fairness_and_conflicts():
    headers, _ = _create_authenticated_headers()
    res = client.post("/api/demo/fog-ripple", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert len(body["strategies"]) == 5
    assert sum(1 for s in body["strategies"] if s["recommended_in_simulation"]) == 1
    assert body["passenger_impact"]["total_passenger_minutes_lost"] > 0

    hist = client.get("/api/simulation/history", headers=headers)
    assert hist.status_code == 200
    assert len(hist.json()["history"]) >= 1


def test_incident_crud_and_non_ml_flag():
    headers, _ = _create_authenticated_headers()
    inc_res = client.post(
        "/api/incident",
        headers=headers,
        json={
            "station_code": "TUNI",
            "incident_type": "Track obstruction",
            "severity": "HIGH",
            "description": "Simulated tree branch on up-line near Tuni.",
        },
    )
    assert inc_res.status_code == 200
    inc = inc_res.json()
    assert inc["ml_model_used"] is False
    assert inc["human_assessment_required"] is True

    res_list = client.get("/api/incidents", headers=headers)
    assert res_list.status_code == 200
    assert len(res_list.json()) >= 1

    resolve_res = client.post(f"/api/incidents/{inc['id']}/resolve", headers=headers)
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "RESOLVED"
