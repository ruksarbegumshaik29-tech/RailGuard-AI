"""Tests for RailGuard AI Multi-Train Smart Scheduling (2, 5, 10, 15, 20 trains)."""

from __future__ import annotations

import uuid
import pytest
from fastapi.testclient import TestClient

from app.database import db
from app.main import app
from app.simulation.multi_scheduler import (
    DEMO_TRAINS_DATA,
    MultiTrainOptimizeRequest,
    list_demo_trains,
    optimize_multi_train_schedule,
    reset_demo_trains,
)

db.init_db()
client = TestClient(app)


def _auth_headers() -> dict:
    email = f"multi_{uuid.uuid4().hex[:8]}@railguard.test"
    res = client.post(
        "/api/auth/signup",
        json={
            "full_name": "Multi Schedule Tester",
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


def test_multi_train_dataset_has_20_unique_trains():
    reset_demo_trains()
    headers = _auth_headers()
    res = client.get("/api/smart-schedule/multi/trains", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert "SIMULATION DATA" in body["data_mode"]
    assert body["count"] == 20
    trains = body["trains"]
    assert len(trains) == 20

    ids = [t["id"] for t in trains]
    numbers = [t["number"] for t in trains]
    assert len(ids) == len(set(ids)), "Train IDs must be unique"
    assert len(numbers) == len(set(numbers)), "Train numbers must be unique"

    categories = {t["type"] for t in trains}
    assert {"Superfast", "Express", "Intercity", "Passenger", "Special"}.issubset(categories)

    for tr in trains:
        assert tr["origin_station"] == "VSKP"
        assert tr["destination_station"] == "RJY"
        assert len(tr["station_sequence"]) == 8
        assert tr["available_recovery_buffer_min"] > 0
        assert tr["estimated_passenger_impact"] >= 0
        assert tr["is_simulated"] is True


def test_multi_train_requires_auth():
    assert client.get("/api/smart-schedule/multi/trains").status_code == 401
    assert client.post("/api/smart-schedule/multi/optimize", json={}).status_code == 401
    assert client.post("/api/smart-schedule/multi/conflicts", json={}).status_code == 401
    assert client.post("/api/smart-schedule/multi/apply").status_code == 401


@pytest.mark.parametrize("train_count", [2, 5, 10, 15, 20])
def test_multi_train_optimization_scales(train_count: int):
    reset_demo_trains()
    selected_ids = [t["id"] for t in DEMO_TRAINS_DATA[:train_count]]
    result = optimize_multi_train_schedule(
        MultiTrainOptimizeRequest(
            train_ids=selected_ids,
            priority_policy="BALANCED_FAIRNESS",
            weather_category="Fog",
            rainfall_mm=5.0,
            fog_severity=0.85,
            allow_departure_shift=True,
            max_departure_shift_min=14.0,
            allow_halt_optimization=True,
            allow_buffer_optimization=True,
            min_safe_headway_min=10.0,
        )
    )
    assert result.trains_evaluated == train_count
    assert len(result.trains) == train_count
    assert result.optimization_applied is True
    assert result.total_delay_optimized_min <= result.total_delay_original_min
    assert result.passenger_minutes_optimized <= result.passenger_minutes_original
    assert result.conflicts_optimized_count <= result.conflicts_original_count
    assert len(result.decision_explanations) >= 4

    # Verify KPI sums match per-train rows exactly
    row_orig_delay = round(sum(r.original_dest_delay_min for r in result.trains), 1)
    row_opt_delay = round(sum(r.optimized_dest_delay_min for r in result.trains), 1)
    row_orig_pm = sum(r.original_passenger_impact for r in result.trains)
    row_opt_pm = sum(r.optimized_passenger_impact for r in result.trains)
    assert result.total_delay_original_min == row_orig_delay
    assert result.total_delay_optimized_min == row_opt_delay
    assert result.passenger_minutes_original == row_orig_pm
    assert result.passenger_minutes_optimized == row_opt_pm

    for row in result.trains:
        assert len(row.station_journey) == 8
        assert len(row.decision_reasons) >= 1
        assert row.delay_saved_min == round(row.original_dest_delay_min - row.optimized_dest_delay_min, 1)


def test_multi_train_conflicts_and_apply_to_twin():
    reset_demo_trains()
    headers = _auth_headers()

    conf_res = client.post(
        "/api/smart-schedule/multi/conflicts",
        headers=headers,
        json={"train_ids": [], "min_safe_headway_min": 12.0},
    )
    assert conf_res.status_code == 200
    conf_body = conf_res.json()
    assert conf_body["trains_evaluated"] == 20
    assert conf_body["conflicts_count"] >= 0

    opt_res = client.post(
        "/api/smart-schedule/multi/optimize",
        headers=headers,
        json={"train_ids": [], "weather_category": "Clear", "fog_severity": 0.0, "rainfall_mm": 0.0},
    )
    assert opt_res.status_code == 200
    opt_body = opt_res.json()
    assert opt_body["trains_evaluated"] == 20
    assert opt_body["total_delay_optimized_min"] < opt_body["total_delay_original_min"]

    apply_res = client.post("/api/smart-schedule/multi/apply", headers=headers)
    assert apply_res.status_code == 200
    apply_body = apply_res.json()
    assert apply_body["status"] == "applied"
    assert apply_body["trains_synced"] == 20

    latest_res = client.get("/api/smart-schedule/multi/latest", headers=headers)
    assert latest_res.status_code == 200
    assert latest_res.json()["has_latest"] is True
    assert latest_res.json()["has_applied"] is True


def test_multi_train_configurable_add_remove_reset():
    reset_demo_trains()
    headers = _auth_headers()

    add_res = client.post(
        "/api/smart-schedule/multi/trains",
        headers=headers,
        json={
            "number": "12999",
            "name": "Hackathon Test Express",
            "type": "Express",
            "priority": 2,
            "passengers": 950,
            "dep_offset_min": 75,
            "start_delay_station": "DVD",
            "initial_delay_min": 14,
        },
    )
    assert add_res.status_code == 201
    new_id = add_res.json()["train"]["id"]
    assert len(list_demo_trains()) == 21

    del_res = client.delete(f"/api/smart-schedule/multi/trains/{new_id}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["remaining_count"] == 20

    reset_res = client.post("/api/smart-schedule/multi/trains/reset", headers=headers)
    assert reset_res.status_code == 200
    assert reset_res.json()["count"] == 20
