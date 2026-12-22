"""SQLite database initialization, synthetic seed data, and CRUD operations."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

DB_PATH = Path(__file__).resolve().parent.parent.parent / "data" / "railguard.db"

SEED_STATIONS = [
    ("VSKP", "Visakhapatnam", 0, 8, 1, "Origin Junction • High Platform Capacity"),
    ("DVD", "Duvvada", 18, 4, 1, "Suburban & Freight Junction • Fog-Prone"),
    ("AKP", "Anakapalle", 33, 3, 0, "Intermediate Town Station"),
    ("YLM", "Elamanchili", 55, 2, 0, "Rural Block Section • Limited Loop"),
    ("TUNI", "Tuni", 97, 3, 1, "Mid-Corridor Loop & Overtake Point"),
    ("ANV", "Annavaram", 114, 3, 0, "Pilgrim Halt • Moderate Dwell"),
    ("SLO", "Samalkot", 151, 4, 1, "Major Junction • Kakinada Branch Merge"),
    ("RJY", "Rajahmundry", 201, 5, 1, "Terminal Junction • Godavari Bridge Approach"),
]

SEED_TRAINS = [
    ("12727_GODAVARI_EXP", "12727 Godavari Express (Simulated)", 1, "06:00", 1200, "High-Priority Superfast Express"),
    ("17240_VSKP_RJY_PASS", "17240 VSKP-RJY Passenger (Simulated)", 2, "06:16", 850, "Stopping Regional Passenger Service"),
]


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS stations (
                code TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                distance_km INTEGER NOT NULL,
                platforms INTEGER NOT NULL,
                has_loop INTEGER NOT NULL,
                characteristics TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS trains (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                priority INTEGER NOT NULL,
                departure_time TEXT NOT NULL,
                assumed_passengers INTEGER NOT NULL,
                service_type TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS simulation_scenarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                scenario_name TEXT NOT NULL,
                parameters_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS simulation_results (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                scenario_id INTEGER,
                recommended_strategy TEXT NOT NULL,
                total_propagated_delay_min REAL NOT NULL,
                passenger_minutes_lost INTEGER NOT NULL,
                conflicts_count INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS incidents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                station_code TEXT NOT NULL,
                affected_segment TEXT NOT NULL,
                affected_trains_json TEXT NOT NULL,
                incident_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                description TEXT NOT NULL,
                reported_by TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'ACTIVE',
                human_assessment_required INTEGER NOT NULL DEFAULT 1,
                suspends_recovery_suggestions INTEGER NOT NULL DEFAULT 1,
                ml_model_used INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS model_metadata (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                model_name TEXT NOT NULL,
                dataset_size INTEGER NOT NULL,
                mae_min REAL NOT NULL,
                rmse_min REAL NOT NULL,
                r2_score REAL NOT NULL,
                trained_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS simulation_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                scenario_name TEXT NOT NULL,
                train1_delay_min REAL NOT NULL,
                weather TEXT NOT NULL,
                recommended_strategy TEXT NOT NULL,
                passenger_minutes_lost INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                mobile_number TEXT NOT NULL,
                state TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS auth_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
            );
            """
        )

        # Seed stations and trains deterministically
        conn.executemany(
            "INSERT OR REPLACE INTO stations (code, name, distance_km, platforms, has_loop, characteristics) VALUES (?, ?, ?, ?, ?, ?)",
            SEED_STATIONS,
        )
        conn.executemany(
            "INSERT OR REPLACE INTO trains (id, name, priority, departure_time, assumed_passengers, service_type) VALUES (?, ?, ?, ?, ?, ?)",
            SEED_TRAINS,
        )
        conn.commit()


def get_stations() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM stations ORDER BY distance_km ASC").fetchall()
    return [dict(r) for r in rows]


def get_trains() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM trains ORDER BY priority ASC").fetchall()
    return [dict(r) for r in rows]


def save_model_metadata(model_name: str, dataset_size: int, mae: float, rmse: float, r2: float) -> None:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO model_metadata (model_name, dataset_size, mae_min, rmse_min, r2_score, trained_at) VALUES (?, ?, ?, ?, ?, ?)",
            (model_name, dataset_size, mae, rmse, r2, now),
        )
        conn.commit()


def log_simulation_run(
    scenario_name: str,
    params: Dict[str, Any],
    recommended_strategy: str,
    total_delay: float,
    pax_minutes: int,
    conflicts_count: int,
    train1_delay: float,
    weather: str,
) -> None:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO simulation_scenarios (scenario_name, parameters_json, created_at) VALUES (?, ?, ?)",
            (scenario_name, json.dumps(params), now),
        )
        conn.execute(
            "INSERT INTO simulation_results (scenario_id, recommended_strategy, total_propagated_delay_min, passenger_minutes_lost, conflicts_count, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (cur.lastrowid, recommended_strategy, total_delay, pax_minutes, conflicts_count, now),
        )
        conn.execute(
            "INSERT INTO simulation_history (scenario_name, train1_delay_min, weather, recommended_strategy, passenger_minutes_lost, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (scenario_name, train1_delay, weather, recommended_strategy, pax_minutes, now),
        )
        conn.commit()


def get_simulation_history(limit: int = 20) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM simulation_history ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [dict(r) for r in rows]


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
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO incidents
            (station_code, affected_segment, affected_trains_json, incident_type, severity, description, reported_by, status, human_assessment_required, suspends_recovery_suggestions, ml_model_used, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 1, ?, 0, ?)
            """,
            (
                station_code,
                affected_segment,
                json.dumps(affected_trains),
                incident_type,
                severity,
                description,
                reported_by,
                1 if suspends_recovery else 0,
                now,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM incidents WHERE id = ?", (cur.lastrowid,)).fetchone()
    return _row_to_incident(row)


def list_incidents() -> List[Dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM incidents ORDER BY id DESC LIMIT 30").fetchall()
    return [_row_to_incident(r) for r in rows]


def resolve_incident(incident_id: int) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        conn.execute("UPDATE incidents SET status = 'RESOLVED' WHERE id = ?", (incident_id,))
        conn.commit()
        row = conn.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,)).fetchone()
    return _row_to_incident(row) if row else None


def _row_to_incident(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "station_code": row["station_code"],
        "affected_segment": row["affected_segment"],
        "affected_trains": json.loads(row["affected_trains_json"]),
        "incident_type": row["incident_type"],
        "severity": row["severity"],
        "description": row["description"],
        "reported_by": row["reported_by"],
        "status": row["status"],
        "human_assessment_required": bool(row["human_assessment_required"]),
        "suspends_recovery_suggestions": bool(row["suspends_recovery_suggestions"]),
        "ml_model_used": bool(row["ml_model_used"]),
        "created_at": row["created_at"],
    }


# --- User & Session Authentication CRUD ---


def create_user(
    full_name: str,
    email: str,
    mobile_number: str,
    state: str,
    password_hash: str,
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    normalized_email = email.strip().lower()
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, mobile_number, state, password_hash, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (full_name.strip(), normalized_email, mobile_number.strip(), state.strip(), password_hash, now),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
    return dict(row)


def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    normalized_email = email.strip().lower()
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (normalized_email,)).fetchone()
    return dict(row) if row else None


def update_user_password(user_id: int, new_password_hash: str) -> None:
    with get_connection() as conn:
        conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (new_password_hash, user_id))
        conn.execute("DELETE FROM auth_sessions WHERE user_id = ?", (user_id,))
        conn.commit()


def create_session(user_id: int, token_hash: str, expires_at: str) -> None:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with get_connection() as conn:
        conn.execute(
            "INSERT INTO auth_sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (user_id, token_hash, expires_at, now),
        )
        conn.commit()


def get_session_user(token_hash: str) -> Optional[Dict[str, Any]]:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.full_name, u.email, u.mobile_number, u.state, u.created_at
            FROM auth_sessions s
            JOIN users u ON s.user_id = u.id
            WHERE s.token_hash = ? AND s.expires_at > ?
            """,
            (token_hash, now),
        ).fetchone()
    return dict(row) if row else None


def delete_session(token_hash: str) -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (token_hash,))
        conn.commit()
