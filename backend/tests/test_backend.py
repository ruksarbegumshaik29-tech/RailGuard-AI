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


def test_jwt_token_format_and_rejection():
    headers, _ = _create_authenticated_headers()
    token = headers["Authorization"].split(" ", 1)[1]
    # Standard HS256 JWT has 3 dot-separated base64url segments
    assert len(token.split(".")) == 3

    tampered = token[:-2] + ("AA" if not token.endswith("AA") else "BB")
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {tampered}"})
    assert res.status_code == 401


def test_corridor_search_routes_and_dashboard_summary():
    headers, _ = _create_authenticated_headers()

    search_num = client.get("/api/trains/search?q=12727", headers=headers)
    assert search_num.status_code == 200
    assert search_num.json()["count"] == 1
    assert "Godavari" in search_num.json()["trains"][0]["name"]

    search_name = client.get("/api/trains/search?q=passenger", headers=headers)
    assert search_name.status_code == 200
    assert search_name.json()["count"] == 1

    train_detail = client.get("/api/trains/12727_GODAVARI_EXP", headers=headers)
    assert train_detail.status_code == 200
    assert len(train_detail.json()["schedule"]) == 8

    station_detail = client.get("/api/stations/DVD", headers=headers)
    assert station_detail.status_code == 200
    assert station_detail.json()["station"]["name"] == "Duvvada"

    routes = client.get("/api/routes?train_id=12727_GODAVARI_EXP", headers=headers)
    assert routes.status_code == 200
    assert len(routes.json()["routes"]) == 8
    assert len(routes.json()["railway_routes"]) == 1
    assert routes.json()["railway_routes"][0]["is_simulated"] is True

    health = client.get("/api/health")
    assert health.json()["database"]["connected"] is True

    summary = client.get("/api/dashboard/summary", headers=headers)
    assert summary.status_code == 200
    body = summary.json()
    assert body["counts"]["stations"] == 8
    assert body["counts"]["railway_routes"] == 1
    assert body["counts"]["trains"] == 2
    assert body["database"]["orm"] == "SQLAlchemy 2.x"
    assert body["database"]["tables_count"] >= 15


def test_ml_validation_and_persistence_endpoints():
    headers, _ = _create_authenticated_headers()

    val = client.get("/api/model/validation", headers=headers)
    assert val.status_code == 200
    vbody = val.json()["validation"]
    assert vbody["valid"] is True
    assert vbody["is_synthetic"] is True
    assert vbody["row_count"] == 2000

    # Run prediction & verify history persistence
    pred = client.post(
        "/api/predict",
        headers=headers,
        json={"train_id": "12727_GODAVARI_EXP", "station_code": "TUNI", "previous_delay_min": 18},
    )
    assert pred.status_code == 200
    phist = client.get("/api/predictions/history", headers=headers)
    assert phist.status_code == 200
    assert len(phist.json()["history"]) >= 1

    # Run what-if simulation & verify what-if, DNA, and recovery plan persistence
    wi = client.post(
        "/api/what-if",
        headers=headers,
        json={
            "scenario_name": "Test Heavy Rain What-If",
            "weather_category": "Rain",
            "rainfall_mm": 55,
            "fog_severity": 0.1,
            "train1_initial_delay_min": 20,
        },
    )
    assert wi.status_code == 200
    assert len(client.get("/api/what-if/history", headers=headers).json()["history"]) >= 1
    assert len(client.get("/api/delay-dna/history", headers=headers).json()["history"]) >= 1
    assert len(client.get("/api/recovery/plans", headers=headers).json()["plans"]) >= 5

    # Passenger impact endpoint
    pax = client.post(
        "/api/passenger-impact",
        headers=headers,
        json={"scenario_name": "Pax Check", "train1_passengers": 1400, "train2_passengers": 900},
    )
    assert pax.status_code == 200
    assert pax.json()["total_passenger_minutes_lost"] >= 0
    assert len(client.get("/api/passenger-impact/history", headers=headers).json()["history"]) >= 1


def test_train_tracking_and_history():
    headers, _ = _create_authenticated_headers()

    # Invalid search returns empty list gracefully
    empty = client.get("/api/trains/search?q=99999NONEXISTENT", headers=headers)
    assert empty.status_code == 200
    assert empty.json()["count"] == 0
    assert empty.json()["trains"] == []

    # Invalid train ID returns 404
    missing = client.get("/api/trains/NO_SUCH_TRAIN/tracking", headers=headers)
    assert missing.status_code == 404

    # Track 12727 Godavari Express at DVD (step 1)
    tr = client.get(
        "/api/trains/12727_GODAVARI_EXP/tracking?start_station_code=DVD&step_index=1&persist=true",
        headers=headers,
    )
    assert tr.status_code == 200
    body = tr.json()
    assert body["live_gps_available"] is False
    assert "SIMULATION MODE" in body["tracking_mode"]
    assert body["simulated_timestamp"]
    assert body["previous_station"]["station_code"] == "VSKP"
    assert body["current_station"]["station_code"] == "DVD"
    assert body["next_station"]["station_code"] == "AKP"
    assert body["current_station"]["latitude"] is not None
    assert body["current_station"]["longitude"] is not None
    assert len(body["route"]) == 8

    # Advance movement simulation via POST /simulate-step (including interpolation)
    mid_step = client.post(
        "/api/trains/12727_GODAVARI_EXP/simulate-step?start_station_code=DVD&step_index=1&segment_progress=0.5&persist=false",
        headers=headers,
    )
    assert mid_step.status_code == 200
    mbody = mid_step.json()
    assert mbody["train_position"]["between_stations"] == "DVD → AKP"
    assert mbody["distance_covered_km"] > body["distance_covered_km"]
    assert mbody["passenger_impact_estimate"]["passenger_minutes_lost"] >= 0

    # Validation rejects out-of-range segment_progress / step_index
    bad_prog = client.post(
        "/api/trains/12727_GODAVARI_EXP/simulate-step?step_index=1&segment_progress=1.5",
        headers=headers,
    )
    assert bad_prog.status_code == 422

    bad_step = client.post(
        "/api/trains/12727_GODAVARI_EXP/simulate-step?step_index=99",
        headers=headers,
    )
    assert bad_step.status_code == 422

    step = client.post(
        "/api/trains/12727_GODAVARI_EXP/simulate-step?start_station_code=DVD&step_index=4",
        headers=headers,
    )
    assert step.status_code == 200
    sbody = step.json()
    assert sbody["current_station"]["station_code"] == "TUNI"
    assert sbody["progress_pct"] > body["progress_pct"]

    # Verify tracking history persisted
    hist = client.get("/api/trains/12727_GODAVARI_EXP/tracking/history?limit=10", headers=headers)
    assert hist.status_code == 200
    items = hist.json()["history"]
    assert len(items) >= 2
    assert any(item["station_code"] == "TUNI" for item in items)
