"""
RAILGUARD AI - Railway Digital Twin, Propagation, Delay DNA, Recovery Arena,
Passenger Fairness, and Conflict Detection Engines.

All schedules, capacities, and occupancies are clearly labelled
SIMULATION MODE — NOT LIVE RAILWAY DATA.
"""

from __future__ import annotations

import hashlib
from datetime import datetime, timedelta
from typing import Dict, List, Tuple
import networkx as nx

from ..ml.engine import DATA_MODE_LABEL, ml_engine
from ..schemas.models import (
    ConflictRecord,
    DelayDNAFingerprint,
    PassengerImpactSummary,
    PredictRequest,
    RippleRequest,
    RippleResponse,
    SimulateRequest,
    SimulateResponse,
    StationJourneyPoint,
    StrategyEvaluation,
)

MIN_SAFE_HEADWAY_MIN = 10.0

STATIONS = [
    {"code": "VSKP", "name": "Visakhapatnam", "km": 0, "platforms": 8, "has_loop": True},
    {"code": "DVD", "name": "Duvvada", "km": 18, "platforms": 4, "has_loop": True},
    {"code": "AKP", "name": "Anakapalle", "km": 33, "platforms": 3, "has_loop": False},
    {"code": "YLM", "name": "Elamanchili", "km": 55, "platforms": 2, "has_loop": False},
    {"code": "TUNI", "name": "Tuni", "km": 97, "platforms": 3, "has_loop": True},
    {"code": "ANV", "name": "Annavaram", "km": 114, "platforms": 3, "has_loop": False},
    {"code": "SLO", "name": "Samalkot", "km": 151, "platforms": 4, "has_loop": True},
    {"code": "RJY", "name": "Rajahmundry", "km": 201, "platforms": 5, "has_loop": True},
]

STATION_CODES = [s["code"] for s in STATIONS]

TRAINS = {
    "12727_GODAVARI_EXP": {
        "name": "12727 Godavari Express (Simulated)",
        "priority": 1,
        "default_passengers": 1200,
        "schedule": {
            "VSKP": {"arr": 0, "halt": 0, "run": 0, "buffer": 0.0},
            "DVD": {"arr": 18, "halt": 2, "run": 18, "buffer": 1.8},
            "AKP": {"arr": 34, "halt": 2, "run": 14, "buffer": 1.5},
            "YLM": {"arr": 56, "halt": 1, "run": 20, "buffer": 2.0},
            "TUNI": {"arr": 94, "halt": 3, "run": 37, "buffer": 3.5},
            "ANV": {"arr": 112, "halt": 2, "run": 15, "buffer": 1.6},
            "SLO": {"arr": 146, "halt": 5, "run": 32, "buffer": 4.0},
            "RJY": {"arr": 192, "halt": 0, "run": 41, "buffer": 4.5},
        },
    },
    "17240_VSKP_RJY_PASS": {
        "name": "17240 VSKP-RJY Passenger (Simulated)",
        "priority": 2,
        "default_passengers": 850,
        "schedule": {
            "VSKP": {"arr": 16, "halt": 0, "run": 0, "buffer": 0.0},
            "DVD": {"arr": 38, "halt": 3, "run": 22, "buffer": 2.2},
            "AKP": {"arr": 58, "halt": 3, "run": 17, "buffer": 2.0},
            "YLM": {"arr": 84, "halt": 2, "run": 23, "buffer": 2.5},
            "TUNI": {"arr": 128, "halt": 5, "run": 42, "buffer": 4.5},
            "ANV": {"arr": 150, "halt": 3, "run": 17, "buffer": 2.0},
            "SLO": {"arr": 192, "halt": 6, "run": 39, "buffer": 4.8},
            "RJY": {"arr": 245, "halt": 0, "run": 47, "buffer": 5.2},
        },
    },
}


def build_corridor_graph() -> nx.DiGraph:
    g = nx.DiGraph()
    for st in STATIONS:
        g.add_node(st["code"], **st)
    for i in range(len(STATIONS) - 1):
        u, v = STATIONS[i], STATIONS[i + 1]
        g.add_edge(u["code"], v["code"], distance_km=v["km"] - u["km"], min_headway_min=MIN_SAFE_HEADWAY_MIN)
    return g


CORRIDOR_GRAPH = build_corridor_graph()


def validate_station(code: str) -> None:
    if code not in STATION_CODES:
        raise ValueError(f"Invalid station_code '{code}'. Must be one of {STATION_CODES}.")


def validate_train(train_id: str) -> None:
    if train_id not in TRAINS:
        raise ValueError(f"Invalid train_id '{train_id}'. Must be one of {list(TRAINS.keys())}.")


def _fmt_time(minutes_from_0600: float) -> str:
    dt = datetime(2026, 1, 1, 6, 0) + timedelta(minutes=round(minutes_from_0600))
    return dt.strftime("%H:%M")


def _weather_segment_penalty(weather: str, rainfall_mm: float, fog_severity: float) -> float:
    if weather == "Clear":
        return 0.0
    if weather == "Rain":
        return round(1.5 + rainfall_mm * 0.05, 1)
    if weather == "Fog":
        return round(2.0 + fog_severity * 4.5, 1)
    return round(4.0 + rainfall_mm * 0.06 + fog_severity * 2.5, 1)


_PROPAGATE_CACHE: Dict[tuple, Tuple[List[StationJourneyPoint], float]] = {}
_PROPAGATE_CACHE_MAX = 256


def propagate_journey(
    req: RippleRequest,
    buffer_bonus: float = 0.0,
    extra_holds: Dict[str, float] | None = None,
) -> Tuple[List[StationJourneyPoint], float]:
    """
    Deterministic multi-station propagation combining ML prediction with:
      Next Delay = MAX(0, Current Delay + Additional Segment Delay - Recovery Buffer)
      Recovery Amount = MAX(0, Current Delay - Next Delay)
      Delay Increase = MAX(0, Next Delay - Current Delay)
    """
    validate_train(req.train_id)
    validate_station(req.start_station_code)
    extra_holds = extra_holds or {}

    cache_key = (
        req.train_id,
        req.start_station_code,
        round(float(req.initial_delay_min), 2),
        req.weather_category,
        round(float(req.rainfall_mm), 2),
        round(float(req.fog_severity), 3),
        round(float(req.recovery_buffer_multiplier), 3),
        round(float(req.halt_duration_delta_min), 2),
        req.time_of_travel,
        req.day_of_week,
        round(float(buffer_bonus), 3),
        tuple(sorted((k, round(float(v), 2)) for k, v in extra_holds.items())),
    )
    cached = _PROPAGATE_CACHE.get(cache_key)
    if cached is not None:
        return [pt.model_copy() for pt in cached[0]], cached[1]

    train_cfg = TRAINS[req.train_id]
    sched = train_cfg["schedule"]
    start_idx = STATION_CODES.index(req.start_station_code)
    seg_weather_pen = _weather_segment_penalty(req.weather_category, req.rainfall_mm, req.fog_severity)

    journey: List[StationJourneyPoint] = []
    current_delay = float(req.initial_delay_min)
    total_buffer_used = 0.0
    total_buffer_avail = 0.0

    for idx, st in enumerate(STATIONS):
        code = st["code"]
        s = sched[code]
        sched_arr = float(s["arr"])
        halt = max(0.0, float(s["halt"]) + (req.halt_duration_delta_min if s["halt"] > 0 else 0.0))
        sched_dep = sched_arr + halt
        sched_run = float(s["run"])
        rec_buf = round(float(s["buffer"]) * req.recovery_buffer_multiplier + buffer_bonus, 2)
        hold_here = extra_holds.get(code, 0.0)

        if idx < start_idx:
            entering_delay = 0.0
            next_delay = 0.0
            ml_pred = 0.0
            add_seg = 0.0
            rec_amt = 0.0
            inc_amt = 0.0
            sim_run = sched_run
            reason = "Prior to simulated delay injection point; operating on schedule."
            status = "On Time"
        elif idx == start_idx:
            entering_delay = 0.0
            next_delay = round(current_delay, 1)
            ml_pred = next_delay
            add_seg = next_delay
            rec_amt = 0.0
            inc_amt = next_delay
            sim_run = round(sched_run + next_delay, 1) if sched_run > 0 else next_delay
            reason = (
                f"Initial simulated delay of {next_delay:.1f} min injected at {st['name']} under {req.weather_category}."
                + (
                    f" Buffer ({rec_buf:.1f}m) not yet applied at injection point."
                    if rec_buf > 0
                    else " No recovery buffer available at origin."
                )
            )
            status = "Severe Bottleneck" if next_delay >= 20 else "Moderate Delay" if next_delay >= 10 else "Minor Delay" if next_delay > 0 else "On Time"
            current_delay = next_delay
        else:
            entering_delay = round(current_delay, 1)
            effective_sched_run = sched_run if sched_run > 0 else 18.0
            raw_sim_run = round(effective_sched_run + seg_weather_pen + hold_here, 1)
            ml_pred = ml_engine.predict_fast(
                PredictRequest(
                    train_id=req.train_id,
                    station_code=STATIONS[idx - 1]["code"],
                    previous_delay_min=min(entering_delay, 240.0),
                    weather_category=req.weather_category,
                    rainfall_mm=req.rainfall_mm,
                    fog_severity=req.fog_severity,
                    scheduled_travel_time_min=effective_sched_run,
                    actual_simulated_travel_time_min=raw_sim_run,
                    halt_duration_min=halt,
                    recovery_buffer_min=rec_buf,
                    time_of_travel=req.time_of_travel,
                    day_of_week=req.day_of_week,
                )
            )
            add_seg = round(seg_weather_pen + hold_here, 1)

            # Core problem-statement formula
            formula_next = max(0.0, entering_delay + add_seg - rec_buf)
            # Blend ML prediction (55%) and deterministic formula (45%) for transparent groundedness
            blended_next = round(0.55 * ml_pred + 0.45 * formula_next, 1)
            if hold_here > 0:
                blended_next = round(blended_next + hold_here * 0.5, 1)

            next_delay = max(0.0, blended_next)
            rec_amt = round(max(0.0, entering_delay - next_delay), 1)
            inc_amt = round(max(0.0, next_delay - entering_delay), 1)
            sim_run = max(0.0, round(raw_sim_run - rec_amt, 1))

            total_buffer_avail += rec_buf
            if rec_amt > 0:
                total_buffer_used += min(rec_buf, rec_amt)

            if next_delay <= 1.0:
                status = "On Time"
            elif rec_amt >= 0.8:
                status = "Recovered"
            elif inc_amt >= 2.0 or next_delay >= 22.0:
                status = "Severe Bottleneck"
            elif next_delay >= 10.0:
                status = "Moderate Delay"
            else:
                status = "Minor Delay"

            if rec_amt > 0:
                reason = (
                    f"Buffer {rec_buf:.1f}m & halt {halt:.0f}m absorbed {rec_amt:.1f}m of delay "
                    f"({entering_delay:.1f}m → {next_delay:.1f}m)."
                )
            elif entering_delay == 0.0 and next_delay == 0.0:
                reason = "Operating on schedule; no upstream delay required recovery."
            elif add_seg > rec_buf:
                reason = (
                    f"No net recovery: {req.weather_category} segment penalty (+{add_seg:.1f}m) exceeded "
                    f"available buffer ({rec_buf:.1f}m); delay moved {entering_delay:.1f}m → {next_delay:.1f}m."
                )
            else:
                reason = (
                    f"No net recovery: ML forecast ({ml_pred:.1f}m) and segment load offset buffer ({rec_buf:.1f}m); "
                    f"delay moved {entering_delay:.1f}m → {next_delay:.1f}m."
                )
            current_delay = next_delay

        pred_arr_min = round(sched_arr + next_delay)
        pred_dep_min = pred_arr_min + round(halt)
        opp_score = round(min(100.0, max(0.0, (rec_buf / 5.5) * 65.0 + (halt / 6.0) * 35.0)), 1)

        journey.append(
            StationJourneyPoint(
                station_code=code,
                station_name=st["name"],
                distance_km=st["km"],
                scheduled_arrival=_fmt_time(sched_arr),
                predicted_arrival=_fmt_time(pred_arr_min),
                scheduled_departure=_fmt_time(sched_dep),
                predicted_departure=_fmt_time(pred_dep_min),
                scheduled_travel_time_min=sched_run,
                simulated_travel_time_min=sim_run,
                halt_duration_min=halt,
                recovery_buffer_min=rec_buf,
                current_delay_min=entering_delay,
                ml_predicted_next_delay_min=ml_pred,
                additional_simulated_delay_min=add_seg,
                predicted_delay_min=next_delay,
                recovery_amount_min=rec_amt,
                delay_increase_min=inc_amt,
                recovery_opportunity_score=opp_score,
                station_impact_status=status,  # type: ignore[arg-type]
                recovery_reason=reason,
            )
        )

    util_pct = round((total_buffer_used / total_buffer_avail) * 100.0, 1) if total_buffer_avail > 0 else 0.0
    result_util = min(100.0, util_pct)
    if len(_PROPAGATE_CACHE) >= _PROPAGATE_CACHE_MAX:
        _PROPAGATE_CACHE.pop(next(iter(_PROPAGATE_CACHE)))
    _PROPAGATE_CACHE[cache_key] = ([pt.model_copy() for pt in journey], result_util)
    return journey, result_util


def build_delay_dna(
    train_id: str,
    start_station: str,
    weather: str,
    journey: List[StationJourneyPoint],
    other_trains_affected: List[str],
) -> DelayDNAFingerprint:
    total_acc = round(sum(p.predicted_delay_min for p in journey), 1)
    max_delay = max((p.predicted_delay_min for p in journey), default=0.0)
    bottlenecks = [p.station_code for p in journey if p.station_impact_status == "Severe Bottleneck" or p.delay_increase_min >= 1.5]
    rec_stations = [p.station_code for p in journey if p.recovery_amount_min >= 0.8]

    intensity = round(min(100.0, (max_delay / 45.0) * 60.0 + (len(bottlenecks) / 8.0) * 40.0), 1)
    sig_str = f"{train_id}-{start_station}-{weather}-{total_acc}"
    fp_id = "DNA-" + hashlib.sha1(sig_str.encode()).hexdigest()[:8].upper()

    signature = [
        {
            "station": p.station_code,
            "delay": p.predicted_delay_min,
            "delta": round(p.delay_increase_min - p.recovery_amount_min, 1),
            "recovery": p.recovery_amount_min,
        }
        for p in journey
    ]

    return DelayDNAFingerprint(
        fingerprint_id=fp_id,
        original_delay_source=f"{start_station} ({weather})",
        propagation_intensity_score=intensity,
        total_accumulated_delay_min=total_acc,
        major_bottlenecks=bottlenecks,
        recovery_stations=rec_stations,
        other_trains_affected=other_trains_affected,
        station_signature=signature,
    )


def detect_conflicts(
    t1_journey: List[StationJourneyPoint],
    t2_journey: List[StationJourneyPoint],
) -> List[ConflictRecord]:
    conflicts: List[ConflictRecord] = []
    t1_sched = TRAINS["12727_GODAVARI_EXP"]["schedule"]
    t2_sched = TRAINS["17240_VSKP_RJY_PASS"]["schedule"]

    for p1, p2 in zip(t1_journey, t2_journey):
        t1_arr = t1_sched[p1.station_code]["arr"] + p1.predicted_delay_min
        t2_arr = t2_sched[p2.station_code]["arr"] + p2.predicted_delay_min
        gap = round(abs(t2_arr - t1_arr), 1)

        if gap < MIN_SAFE_HEADWAY_MIN:
            ctype = "Platform Occupancy Overlap" if gap < 4.5 else "Headway Separation Conflict"
            severity = "HIGH" if gap < 5.0 else "MEDIUM"
            conflicts.append(
                ConflictRecord(
                    conflict_id=f"CONF-{p1.station_code}",
                    conflict_type=ctype,
                    affected_trains=["12727 Godavari Express", "17240 VSKP-RJY Passenger"],
                    station_or_section=f"{p1.station_name} ({p1.station_code})",
                    time_overlap_min=round(MIN_SAFE_HEADWAY_MIN - gap, 1),
                    severity=severity,
                    potential_impact=f"Simulated arrival gap of {gap:.1f} min is below {MIN_SAFE_HEADWAY_MIN:.0f} min safe separation.",
                    recommended_human_review="Prototype simulator flag: Section controller review advised for loop-line sequencing.",
                    disclaimer="Prototype conflict simulator only — NOT a live railway signalling system.",
                )
            )
    return conflicts


def calculate_passenger_fairness(
    t1_journey: List[StationJourneyPoint],
    t2_journey: List[StationJourneyPoint],
    t1_pax: int,
    t2_pax: int,
) -> PassengerImpactSummary:
    t1_final = t1_journey[-1].predicted_delay_min
    t2_final = t2_journey[-1].predicted_delay_min

    t1_pm = int(round(t1_final * t1_pax))
    t2_pm = int(round(t2_final * t2_pax))
    total_pm = t1_pm + t2_pm

    p1_pct = round((t1_pm / total_pm) * 100.0, 1) if total_pm > 0 else 50.0
    p2_pct = round(100.0 - p1_pct, 1) if total_pm > 0 else 50.0

    # Fairness score: penalizes both high total passenger-minutes and lopsided delay burden
    imbalance = abs(t1_final - t2_final)
    fairness = round(max(0.0, min(100.0, 100.0 - (total_pm / 900.0) - imbalance * 1.1)), 1)

    per_station = []
    for p1, p2 in zip(t1_journey, t2_journey):
        st_pm = int(round(p1.predicted_delay_min * (t1_pax * 0.25) + p2.predicted_delay_min * (t2_pax * 0.25)))
        per_station.append(
            {
                "station": p1.station_code,
                "station_name": p1.station_name,
                "exp_delay": p1.predicted_delay_min,
                "pass_delay": p2.predicted_delay_min,
                "passenger_minutes": st_pm,
            }
        )

    return PassengerImpactSummary(
        assumption_label=f"Synthetic Passenger Assumptions: Exp={t1_pax}, Pass={t2_pax}",
        total_passenger_minutes_lost=total_pm,
        train1_passenger_minutes=t1_pm,
        train2_passenger_minutes=t2_pm,
        priority_service_impact_pct=p1_pct,
        other_train_impact_pct=p2_pct,
        fairness_score=fairness,
        per_station_impact=per_station,
    )


def run_full_simulation(req: SimulateRequest, active_incidents_count: int = 0) -> SimulateResponse:
    validate_station(req.train1_start_station)
    validate_station(req.train2_start_station)

    base_t1_req = RippleRequest(
        train_id="12727_GODAVARI_EXP",
        start_station_code=req.train1_start_station,
        initial_delay_min=req.train1_initial_delay_min,
        weather_category=req.weather_category,
        rainfall_mm=req.rainfall_mm,
        fog_severity=req.fog_severity,
        recovery_buffer_multiplier=req.recovery_buffer_multiplier,
        halt_duration_delta_min=req.halt_duration_delta_min,
        time_of_travel=req.time_of_travel,
        day_of_week=req.day_of_week,
    )
    base_t2_req = RippleRequest(
        train_id="17240_VSKP_RJY_PASS",
        start_station_code=req.train2_start_station,
        initial_delay_min=req.train2_initial_delay_min,
        weather_category=req.weather_category,
        rainfall_mm=req.rainfall_mm,
        fog_severity=req.fog_severity,
        recovery_buffer_multiplier=req.recovery_buffer_multiplier,
        halt_duration_delta_min=req.halt_duration_delta_min,
        time_of_travel=req.time_of_travel,
        day_of_week=req.day_of_week,
    )

    t1_base, util_base = propagate_journey(base_t1_req)
    t2_base, _ = propagate_journey(base_t2_req)
    base_conflicts = detect_conflicts(t1_base, t2_base)

    # Normal clear-weather baseline for counterfactual comparison
    clear_t1_req = base_t1_req.model_copy(update={"weather_category": "Clear", "rainfall_mm": 0.0, "fog_severity": 0.0})
    t1_clear, _ = propagate_journey(clear_t1_req)

    other_affected = ["17240 VSKP-RJY Passenger"] if base_conflicts else []
    dna = build_delay_dna("12727_GODAVARI_EXP", req.train1_start_station, req.weather_category, t1_base, other_affected)
    pax_summary = calculate_passenger_fairness(t1_base, t2_base, req.train1_passengers, req.train2_passengers)

    # Evaluate 5 simulation-only strategies dynamically
    strategy_configs = [
        ("NO_INTERVENTION", "1. No Intervention (Baseline)", "Allows delays to propagate without simulated adjustments.", 0.0, 0.0, {}, "Zero disruption to timetable; highest cascading delay."),
        ("PRIORITY_ADJUST", "2. Simulated Priority Adjustment", "Simulates priority clearance for 12727 Godavari Express with Tuni loop overtake.", 1.6, 0.2, {"TUNI": 3.5}, "Protects 1,200 express riders; adds minor loop dwell to Passenger."),
        ("HOLDING_STRATEGY", "3. Simulated Holding Strategy", "Simulates brief early holding at Duvvada to prevent downstream block queuing.", 1.1, 0.9, {"DVD": 2.5}, "Eliminates headway overlap early; trades 2.5m upfront hold for smoother flow."),
        ("TIMETABLE_ADJUST", "4. Simulated Timetable Adjustment", "Simulates compressed halts + increased recovery buffer utilization on open blocks.", 1.9, 1.5, {}, "Best corridor-wide delay recovery; assumes disciplined station dwell."),
        ("CUSTOM_ASSUMPTION", "5. Custom Recovery Assumption", f"Applies user-configured {req.custom_hold_min:.0f}m hold assumption at {req.custom_hold_station}.", 1.4, 1.0, {req.custom_hold_station: req.custom_hold_min}, "Reflects custom operator what-if holding assumption."),
    ]

    w = req.objective_weights
    w_sum = max(0.01, w.delay_weight + w.passenger_weight + w.conflict_weight + w.buffer_weight)
    base_total_delay = t1_base[-1].predicted_delay_min + t2_base[-1].predicted_delay_min

    strategies: List[StrategyEvaluation] = []
    for sid, sname, sdesc, b1, b2, holds, trade in strategy_configs:
        if sid == "NO_INTERVENTION":
            j1, j2, u_pct = t1_base, t2_base, util_base
        else:
            j1, u_pct = propagate_journey(base_t1_req, buffer_bonus=b1)
            j2, _ = propagate_journey(base_t2_req, buffer_bonus=b2, extra_holds=holds)

        confs = detect_conflicts(j1, j2)
        f1 = j1[-1].predicted_delay_min
        f2 = j2[-1].predicted_delay_min
        tot_delay = round(f1 + f2, 1)
        red = round(max(0.0, base_total_delay - tot_delay), 1)
        pax = calculate_passenger_fairness(j1, j2, req.train1_passengers, req.train2_passengers)
        affected_pax = (req.train1_passengers if f1 >= 5 else 0) + (req.train2_passengers if f2 >= 5 else 0)

        # Objective score (0-100, higher is better) computed from actual outputs & configurable weights
        delay_score = max(0.0, 100.0 - tot_delay * 1.4)
        pax_score = max(0.0, 100.0 - (pax.total_passenger_minutes_lost / 650.0))
        conf_score = max(0.0, 100.0 - len(confs) * 28.0)
        buf_score = max(0.0, 100.0 - u_pct * 0.4)

        obj_score = round(
            (delay_score * w.delay_weight + pax_score * w.passenger_weight + conf_score * w.conflict_weight + buf_score * w.buffer_weight)
            / w_sum,
            1,
        )

        strategies.append(
            StrategyEvaluation(
                strategy_id=sid,
                strategy_name=sname,
                description=sdesc,
                final_delay_train1_min=f1,
                final_delay_train2_min=f2,
                total_propagated_delay_min=tot_delay,
                delay_reduction_min=red,
                passenger_minutes_lost=pax.total_passenger_minutes_lost,
                estimated_affected_passengers=affected_pax,
                other_train_impact_min=round(f2 - t2_base[-1].predicted_delay_min, 1),
                potential_conflicts_count=len(confs),
                recovery_buffer_usage_pct=u_pct,
                fairness_score=pax.fairness_score,
                objective_score=obj_score,
                score_breakdown={
                    "delay_component": round(delay_score, 1),
                    "passenger_component": round(pax_score, 1),
                    "conflict_component": round(conf_score, 1),
                    "buffer_component": round(buf_score, 1),
                },
                trade_offs=trade,
                recommended_in_simulation=False,
                flagged_by_incident=active_incidents_count > 0,
            )
        )

    best = max(strategies, key=lambda s: s.objective_score)
    for s in strategies:
        s.recommended_in_simulation = s.strategy_id == best.strategy_id

    inc_warning = (
        f"{active_incidents_count} active simulated incident(s) logged. Recovery suggestions are flagged for mandatory human assessment."
        if active_incidents_count > 0
        else None
    )

    return SimulateResponse(
        data_mode=DATA_MODE_LABEL,
        scenario_name=req.scenario_name,
        train1_journey=t1_base,
        train2_journey=t2_base,
        baseline_train1_journey=t1_clear,
        delay_dna=dna,
        conflicts=base_conflicts,
        strategies=strategies,
        passenger_impact=pax_summary,
        active_incidents_count=active_incidents_count,
        incident_warning=inc_warning,
        total_delay_absorbed_min=round(sum(p.recovery_amount_min for p in t1_base), 1),
        recovery_stations_count=sum(1 for p in t1_base if p.recovery_amount_min > 0),
        recovery_stations_total=len(t1_base),
        recovery_buffer_utilization_pct=util_base,
    )
