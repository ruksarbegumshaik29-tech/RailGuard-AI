"""
RAILGUARD AI - Multi-Train Intelligent Scheduling Engine (20 Configurable Simulated Trains).

Supports simultaneous conflict detection, station platform capacity checks,
priority-aware departure staggering, halt compression, weather-bounded recovery
buffer optimization, explainable scheduling decisions, passenger impact evaluation,
and Digital Twin synchronization across 2 to 20+ trains on the VSKP–RJY corridor.

SIMULATION DATA — NOT OFFICIAL LIVE RAILWAY DATA OR SIGNALLING.
"""

from __future__ import annotations

import copy
from datetime import datetime, timedelta
from typing import Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, Field

from ..ml.engine import ml_engine
from ..schemas.models import (
    DayOfWeekType,
    PredictRequest,
    TimeOfTravel,
    WeatherCategory,
)
from .corridor import (
    MIN_SAFE_HEADWAY_MIN,
    STATION_CODES,
    STATIONS,
    TRAINS,
    _weather_segment_penalty,
)
from .scheduler import ApplyScheduleParams, PriorityPolicy, _weather_max_buffer_multiplier

TrainType = Literal["Superfast", "Express", "Intercity", "Passenger", "Special"]

SIMULATION_DATA_LABEL = "SIMULATION DATA — NOT OFFICIAL LIVE RAILWAY DATA"
CORRIDOR_NAME = "Visakhapatnam → Rajahmundry (VSKP–RJY, 201 km)"

# 20 realistic Indian Railway-style simulated corridor services (VSKP → RJY)
# Base offset `dep_offset_min` is minutes after 06:00.
_DEFAULT_DEMO_TRAINS: List[Dict] = [
    # Superfast (5)
    {"id": "12727_GODAVARI_EXP", "number": "12727", "name": "Godavari Express", "type": "Superfast", "route": "VSKP → RJY (HYB)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 1, "passengers": 1200, "passenger_capacity": 1440, "dep_offset_min": 0, "base_run_scale": 1.00, "start_delay_station": "DVD", "initial_delay_min": 25.0, "halt_scale": 1.0},
    {"id": "12805_JANMABHOOMI_SF", "number": "12805", "name": "Janmabhoomi SF Express", "type": "Superfast", "route": "VSKP → RJY (LPI)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 1, "passengers": 1350, "passenger_capacity": 1560, "dep_offset_min": 22, "base_run_scale": 0.98, "start_delay_station": "AKP", "initial_delay_min": 18.0, "halt_scale": 0.9},
    {"id": "12840_COROMANDEL_SF", "number": "12840", "name": "Coromandel Mail SF", "type": "Superfast", "route": "VSKP → RJY (MAS)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 1, "passengers": 1480, "passenger_capacity": 1680, "dep_offset_min": 55, "base_run_scale": 0.96, "start_delay_station": "VSKP", "initial_delay_min": 12.0, "halt_scale": 0.8},
    {"id": "22204_VISAKHA_DURONTO", "number": "22204", "name": "Visakha Duronto SF", "type": "Superfast", "route": "VSKP → RJY (SC)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 1, "passengers": 1100, "passenger_capacity": 1280, "dep_offset_min": 110, "base_run_scale": 0.93, "start_delay_station": "DVD", "initial_delay_min": 8.0, "halt_scale": 0.7},
    {"id": "12728_GODAVARI_LINK", "number": "12728", "name": "Godavari Link SF", "type": "Superfast", "route": "VSKP → RJY", "origin_station": "VSKP", "destination_station": "RJY", "priority": 1, "passengers": 1220, "passenger_capacity": 1440, "dep_offset_min": 165, "base_run_scale": 0.99, "start_delay_station": "TUNI", "initial_delay_min": 22.0, "halt_scale": 1.0},
    # Express (5)
    {"id": "12703_FALAKNUMA_EXP", "number": "12703", "name": "Falaknuma Express", "type": "Express", "route": "VSKP → RJY (SC)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1280, "passenger_capacity": 1520, "dep_offset_min": 32, "base_run_scale": 1.05, "start_delay_station": "DVD", "initial_delay_min": 16.0, "halt_scale": 1.1},
    {"id": "17239_SIMHADRI_EXP", "number": "17239", "name": "Simhadri Express", "type": "Express", "route": "VSKP → RJY (GNT)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1150, "passenger_capacity": 1400, "dep_offset_min": 68, "base_run_scale": 1.08, "start_delay_station": "YLM", "initial_delay_min": 14.0, "halt_scale": 1.15},
    {"id": "18519_VSKP_LTT_EXP", "number": "18519", "name": "VSKP–LTT Express", "type": "Express", "route": "VSKP → RJY (LTT)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1310, "passenger_capacity": 1560, "dep_offset_min": 92, "base_run_scale": 1.06, "start_delay_station": "VSKP", "initial_delay_min": 30.0, "halt_scale": 1.1},
    {"id": "12863_HWH_SMVB_EXP", "number": "12863", "name": "HWH–SMVB Express", "type": "Express", "route": "VSKP → RJY (SMVB)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1400, "passenger_capacity": 1640, "dep_offset_min": 130, "base_run_scale": 1.04, "start_delay_station": "ANV", "initial_delay_min": 10.0, "halt_scale": 1.0},
    {"id": "17479_PURI_TPTY_EXP", "number": "17479", "name": "Puri–Tirupati Express", "type": "Express", "route": "VSKP → RJY (TPTY)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1180, "passenger_capacity": 1440, "dep_offset_min": 182, "base_run_scale": 1.07, "start_delay_station": "AKP", "initial_delay_min": 20.0, "halt_scale": 1.1},
    # Intercity (4)
    {"id": "12717_RATNACHAL_IC", "number": "12717", "name": "Ratnachal Intercity", "type": "Intercity", "route": "VSKP → RJY (BZA)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 1050, "passenger_capacity": 1240, "dep_offset_min": 42, "base_run_scale": 1.02, "start_delay_station": "DVD", "initial_delay_min": 9.0, "halt_scale": 1.0},
    {"id": "17015_VISAKHA_IC", "number": "17015", "name": "Visakha Intercity", "type": "Intercity", "route": "VSKP → RJY (SC)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 2, "passengers": 980, "passenger_capacity": 1200, "dep_offset_min": 78, "base_run_scale": 1.03, "start_delay_station": "VSKP", "initial_delay_min": 0.0, "halt_scale": 1.0},
    {"id": "17219_GAUTAMI_IC", "number": "17219", "name": "Gautami Intercity", "type": "Intercity", "route": "VSKP → RJY", "origin_station": "VSKP", "destination_station": "RJY", "priority": 3, "passengers": 920, "passenger_capacity": 1160, "dep_offset_min": 120, "base_run_scale": 1.06, "start_delay_station": "SLO", "initial_delay_min": 11.0, "halt_scale": 1.1},
    {"id": "12806_COASTAL_IC", "number": "12806", "name": "Coastal Intercity", "type": "Intercity", "route": "VSKP → RJY (BZA)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 3, "passengers": 960, "passenger_capacity": 1200, "dep_offset_min": 152, "base_run_scale": 1.05, "start_delay_station": "DVD", "initial_delay_min": 5.0, "halt_scale": 1.0},
    # Passenger (3)
    {"id": "17240_VSKP_RJY_PASS", "number": "17240", "name": "VSKP–RJY Passenger", "type": "Passenger", "route": "VSKP → RJY", "origin_station": "VSKP", "destination_station": "RJY", "priority": 3, "passengers": 850, "passenger_capacity": 1100, "dep_offset_min": 16, "base_run_scale": 1.18, "start_delay_station": "VSKP", "initial_delay_min": 6.0, "halt_scale": 1.4},
    {"id": "07466_VSKP_SLO_MEMU", "number": "07466", "name": "VSKP–SLO MEMU Passenger", "type": "Passenger", "route": "VSKP → RJY (SLO)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 4, "passengers": 780, "passenger_capacity": 1000, "dep_offset_min": 62, "base_run_scale": 1.22, "start_delay_station": "AKP", "initial_delay_min": 15.0, "halt_scale": 1.5},
    {"id": "07468_VSKP_RJY_LOCAL", "number": "07468", "name": "VSKP–RJY Fast Passenger", "type": "Passenger", "route": "VSKP → RJY", "origin_station": "VSKP", "destination_station": "RJY", "priority": 3, "passengers": 890, "passenger_capacity": 1120, "dep_offset_min": 138, "base_run_scale": 1.16, "start_delay_station": "YLM", "initial_delay_min": 13.0, "halt_scale": 1.35},
    # Special (3)
    {"id": "08579_VSKP_SC_SPL", "number": "08579", "name": "VSKP–SC Festival Special", "type": "Special", "route": "VSKP → RJY (SC)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 4, "passengers": 1020, "passenger_capacity": 1320, "dep_offset_min": 102, "base_run_scale": 1.15, "start_delay_station": "VSKP", "initial_delay_min": 28.0, "halt_scale": 1.3},
    {"id": "07097_GODAVARI_SPL", "number": "07097", "name": "Godavari Summer Special", "type": "Special", "route": "VSKP → RJY (COA)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 4, "passengers": 940, "passenger_capacity": 1240, "dep_offset_min": 144, "base_run_scale": 1.16, "start_delay_station": "TUNI", "initial_delay_min": 19.0, "halt_scale": 1.25},
    {"id": "08583_VSKP_TPTY_SPL", "number": "08583", "name": "VSKP–TPTY Pilgrim Special", "type": "Special", "route": "VSKP → RJY (TPTY)", "origin_station": "VSKP", "destination_station": "RJY", "priority": 4, "passengers": 1080, "passenger_capacity": 1360, "dep_offset_min": 176, "base_run_scale": 1.14, "start_delay_station": "DVD", "initial_delay_min": 24.0, "halt_scale": 1.3},
]

DEMO_TRAINS_DATA: List[Dict] = copy.deepcopy(_DEFAULT_DEMO_TRAINS)
DEMO_TRAINS_BY_ID: Dict[str, Dict] = {t["id"]: t for t in DEMO_TRAINS_DATA}
_BASE_EXP_SCHED = TRAINS["12727_GODAVARI_EXP"]["schedule"]
_STATION_MAP: Dict[str, Dict] = {s["code"]: s for s in STATIONS}

# In-memory latest / applied multi-train schedule state for Digital Twin sync
_LATEST_MULTI_RESPONSE: Optional["MultiTrainOptimizeResponse"] = None
_APPLIED_MULTI_RESPONSE: Optional["MultiTrainOptimizeResponse"] = None


def _sync_train_index() -> None:
    DEMO_TRAINS_BY_ID.clear()
    for t in DEMO_TRAINS_DATA:
        DEMO_TRAINS_BY_ID[t["id"]] = t


def _fmt_time(minutes_from_0600: float) -> str:
    dt = datetime(2026, 1, 1, 6, 0) + timedelta(minutes=round(minutes_from_0600))
    return dt.strftime("%H:%M")


def _build_train_schedule(cfg: Dict) -> Dict[str, Dict[str, float]]:
    """Derive deterministic station schedule from base corridor template."""
    if cfg["id"] in TRAINS:
        return TRAINS[cfg["id"]]["schedule"]

    sched: Dict[str, Dict[str, float]] = {}
    cum_arr = float(cfg["dep_offset_min"])
    run_scale = float(cfg["base_run_scale"])
    halt_scale = float(cfg["halt_scale"])

    for idx, st in enumerate(STATIONS):
        code = st["code"]
        tpl = _BASE_EXP_SCHED[code]
        if idx == 0:
            sched[code] = {"arr": round(cum_arr, 1), "halt": 0.0, "run": 0.0, "buffer": 0.0}
        else:
            prev_halt = sched[STATIONS[idx - 1]["code"]]["halt"]
            run_min = round(float(tpl["run"]) * run_scale, 1)
            cum_arr += prev_halt + run_min
            halt_min = 0.0 if idx == len(STATIONS) - 1 else round(max(1.0, float(tpl["halt"]) * halt_scale), 1)
            buf_min = round(float(tpl["buffer"]) * (0.95 + 0.08 * cfg["priority"]), 2)
            sched[code] = {"arr": round(cum_arr, 1), "halt": halt_min, "run": run_min, "buffer": buf_min}
    return sched


def _get_status(delay_min: float) -> str:
    if delay_min >= 20:
        return "Severely Delayed"
    if delay_min > 2:
        return "Delayed"
    return "On Time"


def _propagate_generic_train(
    cfg: Dict,
    sched: Dict[str, Dict[str, float]],
    weather: WeatherCategory,
    rainfall_mm: float,
    fog_severity: float,
    buffer_mult: float,
    halt_delta: float,
    dep_shift_min: float,
    time_of_travel: TimeOfTravel,
    day_of_week: DayOfWeekType,
    extra_holds: Optional[Dict[str, float]] = None,
) -> Tuple[List[Dict], float]:
    """Deterministic ML-assisted propagation matching corridor.py formulas."""
    extra_holds = extra_holds or {}
    start_station = cfg["start_delay_station"]
    start_idx = STATION_CODES.index(start_station) if start_station in STATION_CODES else 0
    initial_delay = float(cfg["initial_delay_min"])
    seg_pen = _weather_segment_penalty(weather, rainfall_mm, fog_severity)

    journey: List[Dict] = []
    current_delay = initial_delay
    total_absorbed = 0.0

    for idx, st in enumerate(STATIONS):
        code = st["code"]
        s = sched[code]
        sched_arr = float(s["arr"])
        halt = max(0.0, float(s["halt"]) + (halt_delta if s["halt"] > 0 else 0.0))
        if s["halt"] > 0:
            halt = max(1.0, halt)
        sched_run = float(s["run"])
        rec_buf = round(float(s["buffer"]) * buffer_mult, 2)
        hold_here = extra_holds.get(code, 0.0)

        if idx < start_idx:
            entering_delay = 0.0
            next_delay = 0.0
            rec_amt = 0.0
            inc_amt = 0.0
        elif idx == start_idx:
            entering_delay = 0.0
            next_delay = round(initial_delay, 1)
            rec_amt = 0.0
            inc_amt = next_delay
            current_delay = next_delay
        else:
            entering_delay = round(current_delay, 1)
            eff_run = sched_run if sched_run > 0 else 18.0
            raw_sim_run = round(eff_run + seg_pen + hold_here, 1)
            ml_pred = ml_engine.predict_fast(
                PredictRequest(
                    train_id=cfg["id"] if cfg["id"] in TRAINS else "12727_GODAVARI_EXP",
                    station_code=STATIONS[idx - 1]["code"],
                    previous_delay_min=min(entering_delay, 240.0),
                    weather_category=weather,
                    rainfall_mm=rainfall_mm,
                    fog_severity=fog_severity,
                    scheduled_travel_time_min=eff_run,
                    actual_simulated_travel_time_min=raw_sim_run,
                    halt_duration_min=halt,
                    recovery_buffer_min=rec_buf,
                    time_of_travel=time_of_travel,
                    day_of_week=day_of_week,
                )
            )
            add_seg = round(seg_pen + hold_here, 1)
            formula_next = max(0.0, entering_delay + add_seg - rec_buf)
            blended_next = round(0.55 * ml_pred + 0.45 * formula_next, 1)
            if hold_here > 0:
                blended_next = round(blended_next + hold_here * 0.5, 1)
            next_delay = max(0.0, blended_next)
            rec_amt = round(max(0.0, entering_delay - next_delay), 1)
            inc_amt = round(max(0.0, next_delay - entering_delay), 1)
            total_absorbed += rec_amt
            current_delay = next_delay

        abs_arr = round(sched_arr + dep_shift_min + next_delay, 1)
        journey.append(
            {
                "station_code": code,
                "station_name": st["name"],
                "distance_km": st["km"],
                "scheduled_arrival": _fmt_time(sched_arr),
                "scheduled_departure": _fmt_time(sched_arr + halt),
                "predicted_arrival": _fmt_time(abs_arr),
                "abs_arrival_min": abs_arr,
                "entering_delay_min": entering_delay,
                "predicted_delay_min": next_delay,
                "halt_duration_min": halt,
                "recovery_buffer_min": rec_buf,
                "recovery_amount_min": rec_amt,
                "delay_increase_min": inc_amt,
                "status": _get_status(next_delay),
            }
        )

    return journey, round(total_absorbed, 1)


def list_demo_trains(
    weather_category: WeatherCategory = "Fog",
    rainfall_mm: float = 5.0,
    fog_severity: float = 0.85,
) -> List[Dict]:
    """Return all configured simulated corridor trains with full metadata and baseline predicted delay."""
    items: List[Dict] = []
    for cfg in DEMO_TRAINS_DATA:
        sched = _build_train_schedule(cfg)
        dep_min = sched["VSKP"]["arr"]
        arr_min = sched["RJY"]["arr"]
        total_buffer = round(sum(float(s["buffer"]) for s in sched.values()), 1)

        journey, _ = _propagate_generic_train(
            cfg,
            sched,
            weather_category,
            rainfall_mm,
            fog_severity,
            1.0,
            0.0,
            0.0,
            "Morning",
            "Weekday",
        )
        pred_delay = journey[-1]["predicted_delay_min"]
        pred_arr = journey[-1]["predicted_arrival"]
        pax_impact = int(round(pred_delay * cfg["passengers"]))

        items.append(
            {
                "id": cfg["id"],
                "number": cfg["number"],
                "name": cfg["name"],
                "type": cfg["type"],
                "route": cfg["route"],
                "corridor": CORRIDOR_NAME,
                "origin_station": cfg.get("origin_station", "VSKP"),
                "destination_station": cfg.get("destination_station", "RJY"),
                "priority": cfg["priority"],
                "passengers": cfg["passengers"],
                "passenger_capacity": cfg.get("passenger_capacity", int(cfg["passengers"] * 1.2)),
                "scheduled_departure": _fmt_time(dep_min),
                "scheduled_arrival": _fmt_time(arr_min),
                "predicted_arrival": pred_arr,
                "dep_offset_min": dep_min,
                "start_delay_station": cfg["start_delay_station"],
                "initial_delay_min": cfg["initial_delay_min"],
                "predicted_delay_min": pred_delay,
                "available_recovery_buffer_min": total_buffer,
                "estimated_passenger_impact": pax_impact,
                "station_sequence": list(STATION_CODES),
                "status": _get_status(pred_delay),
                "is_simulated": True,
            }
        )
    return items


class MultiTrainCreateRequest(BaseModel):
    number: str = Field(..., min_length=4, max_length=6, pattern=r"^\d{4,6}$")
    name: str = Field(..., min_length=3, max_length=60)
    type: TrainType = "Express"
    route: Optional[str] = None
    priority: int = Field(default=2, ge=1, le=4)
    passengers: int = Field(default=950, ge=100, le=3000)
    passenger_capacity: Optional[int] = Field(default=None, ge=100, le=3500)
    dep_offset_min: float = Field(default=85.0, ge=0, le=480)
    start_delay_station: str = "DVD"
    initial_delay_min: float = Field(default=12.0, ge=0, le=180)


def add_demo_train(req: MultiTrainCreateRequest) -> Dict:
    """Add a configurable simulated train to the multi-train dataset."""
    if req.start_delay_station not in STATION_CODES:
        raise ValueError(f"Invalid station code '{req.start_delay_station}'. Valid: {STATION_CODES}")
    if any(t["number"] == req.number for t in DEMO_TRAINS_DATA):
        raise ValueError(f"Train number '{req.number}' already exists in the multi-train dataset.")

    safe_slug = "".join(ch if ch.isalnum() else "_" for ch in req.name.upper()).strip("_")[:18]
    tid = f"{req.number}_{safe_slug}"
    if tid in DEMO_TRAINS_BY_ID:
        tid = f"{req.number}_{len(DEMO_TRAINS_DATA) + 1}"

    run_scale_map = {"Superfast": 0.98, "Express": 1.06, "Intercity": 1.04, "Passenger": 1.18, "Special": 1.15}
    halt_scale_map = {"Superfast": 0.9, "Express": 1.1, "Intercity": 1.05, "Passenger": 1.4, "Special": 1.3}

    cfg = {
        "id": tid,
        "number": req.number,
        "name": req.name.strip(),
        "type": req.type,
        "route": (req.route or "VSKP → RJY").strip(),
        "origin_station": "VSKP",
        "destination_station": "RJY",
        "priority": req.priority,
        "passengers": req.passengers,
        "passenger_capacity": req.passenger_capacity or int(round(req.passengers * 1.2)),
        "dep_offset_min": float(req.dep_offset_min),
        "base_run_scale": run_scale_map.get(req.type, 1.06),
        "start_delay_station": req.start_delay_station,
        "initial_delay_min": float(req.initial_delay_min),
        "halt_scale": halt_scale_map.get(req.type, 1.1),
    }
    DEMO_TRAINS_DATA.append(cfg)
    _sync_train_index()
    return [t for t in list_demo_trains() if t["id"] == tid][0]


def remove_demo_train(train_id: str) -> Dict:
    """Remove a train from the configurable multi-train dataset (keeps at least 2)."""
    if train_id not in DEMO_TRAINS_BY_ID:
        raise ValueError(f"Train ID '{train_id}' not found.")
    if len(DEMO_TRAINS_DATA) <= 2:
        raise ValueError("Cannot remove train: at least 2 trains are required for corridor scheduling.")
    removed = DEMO_TRAINS_BY_ID[train_id]
    DEMO_TRAINS_DATA[:] = [t for t in DEMO_TRAINS_DATA if t["id"] != train_id]
    _sync_train_index()
    return {"removed_id": removed["id"], "removed_number": removed["number"], "remaining_count": len(DEMO_TRAINS_DATA)}


def reset_demo_trains() -> List[Dict]:
    """Reset the configurable dataset back to the 20 default Indian Railway-style demo trains."""
    DEMO_TRAINS_DATA[:] = copy.deepcopy(_DEFAULT_DEMO_TRAINS)
    _sync_train_index()
    return list_demo_trains()


class MultiTrainOptimizeRequest(BaseModel):
    train_ids: List[str] = Field(default_factory=list, description="Train IDs to optimize together (empty = all configured trains)")
    priority_policy: PriorityPolicy = "BALANCED_FAIRNESS"
    weather_category: WeatherCategory = "Fog"
    rainfall_mm: float = Field(default=5.0, ge=0, le=200)
    fog_severity: float = Field(default=0.85, ge=0, le=1.0)
    recovery_buffer_multiplier: float = Field(default=1.0, ge=0.2, le=2.5)
    halt_duration_delta_min: float = Field(default=0.0, ge=-3, le=15)
    time_of_travel: TimeOfTravel = "Morning"
    day_of_week: DayOfWeekType = "Weekday"
    allow_departure_shift: bool = True
    max_departure_shift_min: float = Field(default=14.0, ge=0, le=35)
    allow_halt_optimization: bool = True
    allow_buffer_optimization: bool = True
    min_safe_headway_min: float = Field(default=MIN_SAFE_HEADWAY_MIN, ge=5, le=25)


class MultiTrainConflict(BaseModel):
    conflict_id: str
    station_code: str
    station_name: str
    train_a_id: str
    train_b_id: str
    train_a: str
    train_b: str
    gap_min: float
    conflict_type: Literal["Platform Occupancy Overlap", "Headway Separation Conflict"]
    severity: Literal["HIGH", "MEDIUM"]
    station_platforms: int


class MultiTrainDecision(BaseModel):
    id: str
    category: Literal["Priority", "Buffer Optimization", "Halt Optimization", "Departure Shift", "Conflict Resolution", "Weather Safety"]
    title: str
    explanation: str
    expected_impact: str


class MultiTrainStationPoint(BaseModel):
    station_code: str
    station_name: str
    distance_km: int
    scheduled_arrival: str
    original_pred_arrival: str
    optimized_pred_arrival: str
    original_delay_min: float
    optimized_delay_min: float
    delay_saved_min: float
    recovery_buffer_min: float
    recovery_amount_min: float
    halt_duration_min: float
    status: str


class MultiTrainResultRow(BaseModel):
    id: str
    number: str
    name: str
    type: TrainType
    route: str
    priority: int
    passengers: int
    passenger_capacity: int
    scheduled_departure: str
    revised_departure: str
    scheduled_arrival: str
    original_dest_eta: str
    optimized_dest_eta: str
    current_delay_min: float
    original_dest_delay_min: float
    optimized_dest_delay_min: float
    delay_saved_min: float
    departure_shift_min: float
    original_absorbed_min: float
    optimized_absorbed_min: float
    available_recovery_buffer_min: float
    recovery_stations_count: int
    conflicts_original_count: int
    conflicts_optimized_count: int
    original_passenger_impact: int
    optimized_passenger_impact: int
    passenger_impact_saved: int
    status_original: str
    status_optimized: str
    action_summary: str
    decision_reasons: List[str]
    station_journey: List[MultiTrainStationPoint]


class MultiTrainOptimizeResponse(BaseModel):
    data_mode: str
    corridor: str
    priority_policy: PriorityPolicy
    trains_evaluated: int
    total_trains_optimized: int
    optimization_applied: bool
    status_message: str
    total_delay_original_min: float
    total_delay_optimized_min: float
    total_delay_saved_min: float
    delay_reduction_pct: float
    passenger_minutes_original: int
    passenger_minutes_optimized: int
    passenger_minutes_saved: int
    conflicts_original_count: int
    conflicts_optimized_count: int
    conflicts_resolved_count: int
    total_recovery_opportunities: int
    total_delay_absorbed_min: float
    applied_buffer_multiplier: float
    applied_halt_delta_min: float
    trains: List[MultiTrainResultRow]
    original_conflicts: List[MultiTrainConflict]
    optimized_conflicts: List[MultiTrainConflict]
    decision_explanations: List[MultiTrainDecision]
    limitations: List[str]
    recommended_apply_params: ApplyScheduleParams


class MultiTrainConflictResponse(BaseModel):
    data_mode: str
    trains_evaluated: int
    min_safe_headway_min: float
    conflicts_count: int
    high_severity_count: int
    medium_severity_count: int
    conflicts: List[MultiTrainConflict]
    conflicts_by_station: Dict[str, int]
    conflicts_by_train: Dict[str, int]


def _resolve_selected_trains(train_ids: List[str]) -> List[Dict]:
    if train_ids:
        unknown = [tid for tid in train_ids if tid not in DEMO_TRAINS_BY_ID]
        if unknown:
            raise ValueError(f"Unknown train ID(s): {unknown}")
        selected_cfgs = [DEMO_TRAINS_BY_ID[tid] for tid in dict.fromkeys(train_ids)]
    else:
        selected_cfgs = list(DEMO_TRAINS_DATA)

    if len(selected_cfgs) < 2:
        raise ValueError("Please select at least 2 trains for multi-train conflict analysis and optimization.")
    return selected_cfgs


def _detect_multi_conflicts(
    journeys: Dict[str, List[Dict]],
    train_meta: Dict[str, Dict],
    min_headway: float,
) -> Tuple[List[MultiTrainConflict], Dict[str, int], Dict[str, int]]:
    conflicts: List[MultiTrainConflict] = []
    per_train_count: Dict[str, int] = {tid: 0 for tid in journeys}
    per_station_count: Dict[str, int] = {st["code"]: 0 for st in STATIONS}
    ids = list(journeys.keys())

    for st_idx, st in enumerate(STATIONS):
        code = st["code"]
        platforms = int(st.get("platforms", 2))
        arrivals = sorted(
            [(journeys[tid][st_idx]["abs_arrival_min"], tid) for tid in ids],
            key=lambda x: x[0],
        )
        for i in range(len(arrivals)):
            arr_a, tid_a = arrivals[i]
            for j in range(i + 1, len(arrivals)):
                arr_b, tid_b = arrivals[j]
                gap = round(arr_b - arr_a, 1)
                if gap >= min_headway:
                    break
                ctype: Literal["Platform Occupancy Overlap", "Headway Separation Conflict"] = (
                    "Platform Occupancy Overlap" if gap < 4.5 else "Headway Separation Conflict"
                )
                sev: Literal["HIGH", "MEDIUM"] = "HIGH" if gap < 5.0 or platforms <= 2 else "MEDIUM"
                conflicts.append(
                    MultiTrainConflict(
                        conflict_id=f"MC-{code}-{train_meta[tid_a]['number']}-{train_meta[tid_b]['number']}",
                        station_code=code,
                        station_name=st["name"],
                        train_a_id=tid_a,
                        train_b_id=tid_b,
                        train_a=f"{train_meta[tid_a]['number']} {train_meta[tid_a]['name']}",
                        train_b=f"{train_meta[tid_b]['number']} {train_meta[tid_b]['name']}",
                        gap_min=gap,
                        conflict_type=ctype,
                        severity=sev,
                        station_platforms=platforms,
                    )
                )
                per_train_count[tid_a] += 1
                per_train_count[tid_b] += 1
                per_station_count[code] += 1

    return conflicts, per_train_count, per_station_count


def detect_multi_train_conflicts(req: MultiTrainOptimizeRequest) -> MultiTrainConflictResponse:
    """Detect baseline station occupancy and headway conflicts for selected trains."""
    selected_cfgs = _resolve_selected_trains(req.train_ids)
    scheds = {cfg["id"]: _build_train_schedule(cfg) for cfg in selected_cfgs}
    meta = {cfg["id"]: cfg for cfg in selected_cfgs}

    journeys: Dict[str, List[Dict]] = {}
    for cfg in selected_cfgs:
        j, _ = _propagate_generic_train(
            cfg,
            scheds[cfg["id"]],
            req.weather_category,
            req.rainfall_mm,
            req.fog_severity,
            req.recovery_buffer_multiplier,
            req.halt_duration_delta_min,
            0.0,
            req.time_of_travel,
            req.day_of_week,
        )
        journeys[cfg["id"]] = j

    conflicts, per_train, per_station = _detect_multi_conflicts(journeys, meta, req.min_safe_headway_min)
    high_cnt = sum(1 for c in conflicts if c.severity == "HIGH")
    return MultiTrainConflictResponse(
        data_mode=SIMULATION_DATA_LABEL,
        trains_evaluated=len(selected_cfgs),
        min_safe_headway_min=req.min_safe_headway_min,
        conflicts_count=len(conflicts),
        high_severity_count=high_cnt,
        medium_severity_count=len(conflicts) - high_cnt,
        conflicts=conflicts,
        conflicts_by_station=per_station,
        conflicts_by_train=per_train,
    )


def optimize_multi_train_schedule(req: MultiTrainOptimizeRequest) -> MultiTrainOptimizeResponse:
    """Simultaneously optimize 2..20+ simulated corridor trains."""
    global _LATEST_MULTI_RESPONSE
    selected_cfgs = _resolve_selected_trains(req.train_ids)
    scheds = {cfg["id"]: _build_train_schedule(cfg) for cfg in selected_cfgs}
    meta = {cfg["id"]: cfg for cfg in selected_cfgs}

    # 1. Baseline propagation
    orig_journeys: Dict[str, List[Dict]] = {}
    orig_absorbed: Dict[str, float] = {}
    for cfg in selected_cfgs:
        j, abs_m = _propagate_generic_train(
            cfg,
            scheds[cfg["id"]],
            req.weather_category,
            req.rainfall_mm,
            req.fog_severity,
            req.recovery_buffer_multiplier,
            req.halt_duration_delta_min,
            0.0,
            req.time_of_travel,
            req.day_of_week,
        )
        orig_journeys[cfg["id"]] = j
        orig_absorbed[cfg["id"]] = abs_m

    orig_conflicts, orig_conf_counts, orig_station_conf = _detect_multi_conflicts(
        orig_journeys, meta, req.min_safe_headway_min
    )

    # 2. Compute weather-bounded buffer & halt adjustments
    opt_buf_mult = (
        _weather_max_buffer_multiplier(req.weather_category, req.recovery_buffer_multiplier)
        if req.allow_buffer_optimization
        else req.recovery_buffer_multiplier
    )
    if req.allow_halt_optimization:
        opt_halt_delta = max(-3.0, req.halt_duration_delta_min - (1.0 if req.priority_policy != "CONFLICT_FREE" else 0.5))
    else:
        opt_halt_delta = req.halt_duration_delta_min

    # 3. Initial optimized propagation before departure staggering
    dep_shifts: Dict[str, float] = {cfg["id"]: 0.0 for cfg in selected_cfgs}
    shift_reasons: Dict[str, List[str]] = {cfg["id"]: [] for cfg in selected_cfgs}
    opt_journeys: Dict[str, List[Dict]] = {}
    opt_absorbed: Dict[str, float] = {}
    for cfg in selected_cfgs:
        j, abs_m = _propagate_generic_train(
            cfg,
            scheds[cfg["id"]],
            req.weather_category,
            req.rainfall_mm,
            req.fog_severity,
            opt_buf_mult,
            opt_halt_delta,
            0.0,
            req.time_of_travel,
            req.day_of_week,
        )
        opt_journeys[cfg["id"]] = j
        opt_absorbed[cfg["id"]] = abs_m

    # 4. Priority-aware non-worsening departure staggering to resolve real headway conflicts
    if req.allow_departure_shift and req.max_departure_shift_min > 0:
        priority_order = sorted(
            selected_cfgs,
            key=lambda c: (
                c["priority"] if req.priority_policy in {"EXPRESS_FIRST", "CONFLICT_FREE", "BALANCED_FAIRNESS"} else -c["passengers"],
                -c["passengers"] if req.priority_policy == "BALANCED_FAIRNESS" else 0,
                scheds[c["id"]]["VSKP"]["arr"],
            ),
        )
        # Keep the best (lowest conflict count) shift vector seen so far
        conflicts_best, _, _ = _detect_multi_conflicts(opt_journeys, meta, req.min_safe_headway_min)
        best_conflict_count = len(conflicts_best)

        for _pass in range(6):
            conflicts_now, _, _ = _detect_multi_conflicts(opt_journeys, meta, req.min_safe_headway_min)
            if not conflicts_now:
                break
            adjusted_any = False
            for conf in conflicts_now:
                pair_cfgs = [c for c in priority_order if c["id"] in {conf.train_a_id, conf.train_b_id}]
                if len(pair_cfgs) < 2:
                    continue
                higher, lower = pair_cfgs[0], pair_cfgs[-1]
                tid = lower["id"]
                needed = round(req.min_safe_headway_min - conf.gap_min + 0.5, 1)
                if needed <= 0:
                    continue
                new_shift = min(req.max_departure_shift_min, round(dep_shifts[tid] + needed, 1))
                if new_shift <= dep_shifts[tid]:
                    continue
                delta_shift = round(new_shift - dep_shifts[tid], 1)

                # Tentatively apply shift and check if total conflicts strictly decrease
                for pt in opt_journeys[tid]:
                    pt["abs_arrival_min"] = round(pt["abs_arrival_min"] + delta_shift, 1)
                    pt["predicted_arrival"] = _fmt_time(pt["abs_arrival_min"])
                cand_conflicts, _, _ = _detect_multi_conflicts(opt_journeys, meta, req.min_safe_headway_min)

                if len(cand_conflicts) < best_conflict_count:
                    best_conflict_count = len(cand_conflicts)
                    dep_shifts[tid] = new_shift
                    reason = (
                        f"Shifted departure +{delta_shift:.1f}m to clear {conf.conflict_type} "
                        f"with {higher['number']} {higher['name']} at {conf.station_code} (gap {conf.gap_min:.1f}m < {req.min_safe_headway_min:.0f}m)."
                    )
                    if len(shift_reasons[tid]) < 2 and reason not in shift_reasons[tid]:
                        shift_reasons[tid].append(reason)
                    adjusted_any = True
                else:
                    # Roll back shift that would not reduce total corridor conflicts
                    for pt in opt_journeys[tid]:
                        pt["abs_arrival_min"] = round(pt["abs_arrival_min"] - delta_shift, 1)
                        pt["predicted_arrival"] = _fmt_time(pt["abs_arrival_min"])
            if not adjusted_any:
                break

    opt_conflicts, opt_conf_counts, _ = _detect_multi_conflicts(opt_journeys, meta, req.min_safe_headway_min)
    # Final safety guard: never return more conflicts than baseline if departure staggering didn't help
    if len(opt_conflicts) > len(orig_conflicts) and any(v > 0 for v in dep_shifts.values()):
        for tid, sh in list(dep_shifts.items()):
            if sh > 0:
                for pt in opt_journeys[tid]:
                    pt["abs_arrival_min"] = round(pt["abs_arrival_min"] - sh, 1)
                    pt["predicted_arrival"] = _fmt_time(pt["abs_arrival_min"])
                dep_shifts[tid] = 0.0
                shift_reasons[tid].clear()
        opt_conflicts, opt_conf_counts, _ = _detect_multi_conflicts(opt_journeys, meta, req.min_safe_headway_min)

    # 5. Assemble response rows & aggregate KPIs
    rows: List[MultiTrainResultRow] = []
    tot_orig_delay = 0.0
    tot_opt_delay = 0.0
    tot_orig_pm = 0
    tot_opt_pm = 0
    tot_rec_opps = 0
    tot_absorbed = 0.0
    trains_optimized_count = 0

    for cfg in selected_cfgs:
        tid = cfg["id"]
        o_j = orig_journeys[tid]
        n_j = opt_journeys[tid]
        o_dest = o_j[-1]["predicted_delay_min"]
        n_dest = n_j[-1]["predicted_delay_min"]
        saved = round(o_dest - n_dest, 1)

        orig_pm = int(round(o_dest * cfg["passengers"]))
        opt_pm = int(round(n_dest * cfg["passengers"]))
        tot_orig_delay += o_dest
        tot_opt_delay += n_dest
        tot_orig_pm += orig_pm
        tot_opt_pm += opt_pm
        rec_stations = sum(1 for pt in n_j if pt["recovery_amount_min"] > 0)
        tot_rec_opps += rec_stations
        tot_absorbed += opt_absorbed[tid]

        total_buf = round(sum(float(s["buffer"]) for s in scheds[tid].values()), 1)
        revised_dep = _fmt_time(scheds[tid]["VSKP"]["arr"] + dep_shifts[tid])

        reasons: List[str] = []
        actions: List[str] = []
        if saved > 0:
            actions.append(f"-{saved:.1f}m delay")
            reasons.append(
                f"Recovered {saved:.1f}m destination delay by using {opt_buf_mult:.2f}× weather-bounded recovery buffer"
                + (f" and {abs(opt_halt_delta):.1f}m halt compression." if opt_halt_delta < 0 else ".")
            )
        if dep_shifts[tid] > 0:
            actions.append(f"Dep +{dep_shifts[tid]:.1f}m")
            reasons.extend(shift_reasons[tid] or [f"Origin departure shifted +{dep_shifts[tid]:.1f}m for corridor separation."])
        if opt_conf_counts[tid] < orig_conf_counts[tid]:
            cleared = orig_conf_counts[tid] - opt_conf_counts[tid]
            actions.append(f"Cleared {cleared} conflict(s)")
            reasons.append(f"Cleared {cleared} headway/platform overlap(s) relative to baseline schedule.")
        if opt_conf_counts[tid] > 0:
            reasons.append(f"{opt_conf_counts[tid]} conflict(s) remain within the {req.max_departure_shift_min:.0f}m shift cap.")
        if not actions:
            actions.append("Retained schedule")
            reasons.append("Schedule already balanced under active weather and priority policy.")

        if saved > 0 or dep_shifts[tid] > 0 or opt_conf_counts[tid] < orig_conf_counts[tid]:
            trains_optimized_count += 1

        station_points = [
            MultiTrainStationPoint(
                station_code=o_pt["station_code"],
                station_name=o_pt["station_name"],
                distance_km=o_pt["distance_km"],
                scheduled_arrival=o_pt["scheduled_arrival"],
                original_pred_arrival=o_pt["predicted_arrival"],
                optimized_pred_arrival=n_pt["predicted_arrival"],
                original_delay_min=o_pt["predicted_delay_min"],
                optimized_delay_min=n_pt["predicted_delay_min"],
                delay_saved_min=round(o_pt["predicted_delay_min"] - n_pt["predicted_delay_min"], 1),
                recovery_buffer_min=n_pt["recovery_buffer_min"],
                recovery_amount_min=n_pt["recovery_amount_min"],
                halt_duration_min=n_pt["halt_duration_min"],
                status=n_pt["status"],
            )
            for o_pt, n_pt in zip(o_j, n_j)
        ]

        rows.append(
            MultiTrainResultRow(
                id=tid,
                number=cfg["number"],
                name=cfg["name"],
                type=cfg["type"],
                route=cfg["route"],
                priority=cfg["priority"],
                passengers=cfg["passengers"],
                passenger_capacity=cfg.get("passenger_capacity", int(cfg["passengers"] * 1.2)),
                scheduled_departure=o_j[0]["scheduled_arrival"],
                revised_departure=revised_dep,
                scheduled_arrival=o_j[-1]["scheduled_arrival"],
                original_dest_eta=o_j[-1]["predicted_arrival"],
                optimized_dest_eta=n_j[-1]["predicted_arrival"],
                current_delay_min=cfg["initial_delay_min"],
                original_dest_delay_min=o_dest,
                optimized_dest_delay_min=n_dest,
                delay_saved_min=saved,
                departure_shift_min=dep_shifts[tid],
                original_absorbed_min=orig_absorbed[tid],
                optimized_absorbed_min=opt_absorbed[tid],
                available_recovery_buffer_min=total_buf,
                recovery_stations_count=rec_stations,
                conflicts_original_count=orig_conf_counts[tid],
                conflicts_optimized_count=opt_conf_counts[tid],
                original_passenger_impact=orig_pm,
                optimized_passenger_impact=opt_pm,
                passenger_impact_saved=orig_pm - opt_pm,
                status_original=o_j[-1]["status"],
                status_optimized=n_j[-1]["status"],
                action_summary="; ".join(actions),
                decision_reasons=reasons,
                station_journey=station_points,
            )
        )

    tot_orig_delay = round(tot_orig_delay, 1)
    tot_opt_delay = round(tot_opt_delay, 1)
    tot_saved = round(tot_orig_delay - tot_opt_delay, 1)
    delay_red_pct = round((tot_saved / tot_orig_delay) * 100.0, 1) if tot_orig_delay > 0 else 0.0
    conflicts_resolved = max(0, len(orig_conflicts) - len(opt_conflicts))
    changed = (
        opt_buf_mult != req.recovery_buffer_multiplier
        or opt_halt_delta != req.halt_duration_delta_min
        or any(v > 0 for v in dep_shifts.values())
    )

    # 6. Top-level decision explanations
    top_conflict_st = max(orig_station_conf.items(), key=lambda kv: kv[1])[0] if any(orig_station_conf.values()) else "DVD"
    decisions: List[MultiTrainDecision] = [
        MultiTrainDecision(
            id="DEC-PRIORITY",
            category="Priority",
            title=f"Applied {req.priority_policy.replace('_', ' ').title()} Policy",
            explanation=(
                "Higher-priority Superfast/Express services (P1–P2) or higher-occupancy trains receive protected corridor slots "
                "while lower-priority services absorb departure staggering when headways collide."
            ),
            expected_impact=f"{trains_optimized_count} of {len(rows)} trains adjusted based on priority and occupancy.",
        ),
        MultiTrainDecision(
            id="DEC-BUFFER",
            category="Buffer Optimization",
            title=f"Weather-Bounded Recovery Buffer ({opt_buf_mult:.2f}×)",
            explanation=(
                f"Under {req.weather_category} conditions (fog {req.fog_severity:.2f}, rain {req.rainfall_mm:.1f}mm), "
                f"segment recovery buffers were scaled to {opt_buf_mult:.2f}× within safety caps to absorb propagated delay."
            ),
            expected_impact=f"Absorbed {round(tot_absorbed, 1):.1f} min across {tot_rec_opps} station recovery opportunities.",
        ),
        MultiTrainDecision(
            id="DEC-HALT",
            category="Halt Optimization",
            title=f"Dynamic Halt Compression ({opt_halt_delta:+.1f} min/stop)",
            explanation=(
                "Intermediate station halts were tightened within a 1-minute minimum dwell floor where enabled, "
                "reducing cumulative ripple delay without skipping scheduled stops."
            ),
            expected_impact=f"Combined destination delay changed from {tot_orig_delay:.1f}m to {tot_opt_delay:.1f}m ({delay_red_pct:+.1f}%).",
        ),
        MultiTrainDecision(
            id="DEC-CONFLICT",
            category="Conflict Resolution",
            title=f"Priority Departure Staggering ({len(orig_conflicts)} → {len(opt_conflicts)} conflicts)",
            explanation=(
                f"Detected {len(orig_conflicts)} initial headway/platform overlap(s) with peak congestion near {top_conflict_st}. "
                f"Iterative staggering shifted lower-priority departures up to {req.max_departure_shift_min:.0f}m to preserve {req.min_safe_headway_min:.0f}m separation."
            ),
            expected_impact=f"Resolved {conflicts_resolved} conflict(s) and saved {max(0, tot_orig_pm - tot_opt_pm):,} pax-min.",
        ),
    ]

    # Pick representative primary & passenger trains dynamically for Digital Twin sync
    sorted_by_prio = sorted(selected_cfgs, key=lambda c: (c["priority"], -c["initial_delay_min"]))
    primary_cfg = sorted_by_prio[0]
    pass_candidates = [c for c in selected_cfgs if c["type"] in {"Passenger", "Special"}]
    secondary_cfg = pass_candidates[0] if pass_candidates else sorted_by_prio[-1]

    msg = (
        f"Optimized {len(rows)} simulated trains: saved {tot_saved:.1f}m combined delay ({delay_red_pct:.1f}%), "
        f"resolved {conflicts_resolved} conflict(s), and reduced passenger impact by "
        f"{max(0, tot_orig_pm - tot_opt_pm):,} pax-min."
        if changed
        else f"Analyzed {len(rows)} trains; all optimization toggles disabled so baseline retained."
    )

    response = MultiTrainOptimizeResponse(
        data_mode=SIMULATION_DATA_LABEL,
        corridor=CORRIDOR_NAME,
        priority_policy=req.priority_policy,
        trains_evaluated=len(rows),
        total_trains_optimized=trains_optimized_count,
        optimization_applied=changed,
        status_message=msg,
        total_delay_original_min=tot_orig_delay,
        total_delay_optimized_min=tot_opt_delay,
        total_delay_saved_min=tot_saved,
        delay_reduction_pct=delay_red_pct,
        passenger_minutes_original=tot_orig_pm,
        passenger_minutes_optimized=tot_opt_pm,
        passenger_minutes_saved=tot_orig_pm - tot_opt_pm,
        conflicts_original_count=len(orig_conflicts),
        conflicts_optimized_count=len(opt_conflicts),
        conflicts_resolved_count=conflicts_resolved,
        total_recovery_opportunities=tot_rec_opps,
        total_delay_absorbed_min=round(tot_absorbed, 1),
        applied_buffer_multiplier=round(opt_buf_mult, 2),
        applied_halt_delta_min=round(opt_halt_delta, 1),
        trains=rows,
        original_conflicts=orig_conflicts,
        optimized_conflicts=opt_conflicts,
        decision_explanations=decisions,
        limitations=[
            SIMULATION_DATA_LABEL + " — excludes live GPS telemetry and operational signalling.",
            f"Buffer optimization capped at {_weather_max_buffer_multiplier(req.weather_category, req.recovery_buffer_multiplier):.2f}× under {req.weather_category}.",
            "Departure staggering shifts lower-priority trains forward within the configured max shift to clear headway overlaps.",
        ],
        recommended_apply_params=ApplyScheduleParams(
            train1_start_station=primary_cfg["start_delay_station"],
            train1_initial_delay_min=float(primary_cfg["initial_delay_min"]),
            train2_start_station=secondary_cfg["start_delay_station"],
            train2_initial_delay_min=float(secondary_cfg["initial_delay_min"]),
            recovery_buffer_multiplier=round(opt_buf_mult, 2),
            halt_duration_delta_min=round(opt_halt_delta, 1),
            custom_hold_station="TUNI",
            custom_hold_min=0.0,
            weather_category=req.weather_category,
            rainfall_mm=req.rainfall_mm,
            fog_severity=req.fog_severity,
            time_of_travel=req.time_of_travel,
            day_of_week=req.day_of_week,
        ),
    )
    _LATEST_MULTI_RESPONSE = response
    return response


def get_latest_multi_schedule() -> Optional[MultiTrainOptimizeResponse]:
    return _LATEST_MULTI_RESPONSE


def apply_multi_schedule_to_twin(payload: Optional[MultiTrainOptimizeResponse] = None) -> Dict:
    """Persist the latest/provided optimized multi-train schedule in active Digital Twin state."""
    global _APPLIED_MULTI_RESPONSE
    target = payload or _LATEST_MULTI_RESPONSE
    if target is None:
        raise ValueError("No optimized multi-train schedule available to apply. Run optimization first.")
    _APPLIED_MULTI_RESPONSE = target
    return {
        "status": "applied",
        "data_mode": SIMULATION_DATA_LABEL,
        "corridor": CORRIDOR_NAME,
        "trains_synced": target.trains_evaluated,
        "total_delay_saved_min": target.total_delay_saved_min,
        "conflicts_resolved_count": target.conflicts_resolved_count,
        "recommended_apply_params": target.recommended_apply_params.model_dump(),
        "schedule": target.model_dump(),
    }


def get_applied_multi_schedule() -> Optional[MultiTrainOptimizeResponse]:
    return _APPLIED_MULTI_RESPONSE
