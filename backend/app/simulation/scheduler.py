"""
RAILGUARD AI - Smart Scheduling Optimization Engine.

Additive, backward-compatible corridor scheduling optimizer that reuses the
existing station network, train schedules, delay propagation, ML predictions,
conflict detection, and passenger fairness engines.

SIMULATION MODE — NOT LIVE RAILWAY DATA OR OPERATIONAL SIGNALLING.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from ..ml.engine import DATA_MODE_LABEL
from ..schemas.models import (
    ConflictRecord,
    RippleRequest,
    StationJourneyPoint,
    TimeOfTravel,
    DayOfWeekType,
    WeatherCategory,
)
from .corridor import (
    MIN_SAFE_HEADWAY_MIN,
    STATION_CODES,
    STATIONS,
    TRAINS,
    calculate_passenger_fairness,
    propagate_journey,
    validate_station,
)

PriorityPolicy = Literal["EXPRESS_FIRST", "BALANCED_FAIRNESS", "PASSENGER_FIRST", "CONFLICT_FREE"]


class SmartScheduleRequest(BaseModel):
    scenario_name: str = "Smart Schedule Optimization"
    train1_start_station: str = "DVD"
    train1_initial_delay_min: float = Field(default=25.0, ge=0, le=240)
    train1_passengers: int = Field(default=1200, ge=50, le=3000)
    train2_start_station: str = "VSKP"
    train2_initial_delay_min: float = Field(default=6.0, ge=0, le=240)
    train2_passengers: int = Field(default=850, ge=50, le=3000)
    weather_category: WeatherCategory = "Fog"
    rainfall_mm: float = Field(default=5.0, ge=0, le=200)
    fog_severity: float = Field(default=0.85, ge=0, le=1.0)
    recovery_buffer_multiplier: float = Field(default=1.0, ge=0.2, le=2.5)
    halt_duration_delta_min: float = Field(default=0.0, ge=-3, le=15)
    time_of_travel: TimeOfTravel = "Morning"
    day_of_week: DayOfWeekType = "Weekday"
    priority_policy: PriorityPolicy = "BALANCED_FAIRNESS"
    allow_departure_shift: bool = True
    max_departure_shift_min: float = Field(default=10.0, ge=0, le=30)
    allow_halt_optimization: bool = True
    allow_buffer_optimization: bool = True
    min_safe_headway_min: float = Field(default=MIN_SAFE_HEADWAY_MIN, ge=5, le=25)


class ScheduleComparisonRow(BaseModel):
    station_code: str
    station_name: str
    distance_km: int
    platforms: int
    has_loop: bool
    scheduled_arrival: str
    scheduled_departure: str
    original_pred_arrival: str
    optimized_pred_arrival: str
    original_delay_min: float
    optimized_delay_min: float
    delay_saved_min: float
    original_halt_min: float
    optimized_halt_min: float
    original_buffer_min: float
    optimized_buffer_min: float
    original_recovery_min: float
    optimized_recovery_min: float
    headway_gap_original_min: float
    headway_gap_optimized_min: float
    conflict_original: bool
    conflict_optimized: bool
    action_note: str


class TrainScheduleSummary(BaseModel):
    train_id: str
    train_name: str
    priority: int
    passengers: int
    scheduled_dest_eta: str
    original_dest_eta: str
    optimized_dest_eta: str
    original_dest_delay_min: float
    optimized_dest_delay_min: float
    delay_saved_min: float
    departure_shift_min: float
    original_absorbed_min: float
    optimized_absorbed_min: float
    original_recovery_stations: int
    optimized_recovery_stations: int


class SchedulingRecommendation(BaseModel):
    id: str
    category: Literal["Priority", "Departure Shift", "Halt Optimization", "Buffer Allocation", "Weather", "Conflict Resolution"]
    title: str
    explanation: str
    expected_impact: str
    severity: Literal["high", "medium", "info"]


class ApplyScheduleParams(BaseModel):
    train1_start_station: str
    train1_initial_delay_min: float
    train2_start_station: str
    train2_initial_delay_min: float
    recovery_buffer_multiplier: float
    halt_duration_delta_min: float
    custom_hold_station: str
    custom_hold_min: float
    weather_category: WeatherCategory
    rainfall_mm: float
    fog_severity: float
    time_of_travel: TimeOfTravel
    day_of_week: DayOfWeekType


class SmartScheduleResponse(BaseModel):
    data_mode: str
    priority_policy: PriorityPolicy
    optimization_applied: bool
    status_message: str
    score_original: float
    score_optimized: float
    conflicts_original_count: int
    conflicts_optimized_count: int
    conflicts_resolved_count: int
    total_delay_original_min: float
    total_delay_optimized_min: float
    total_delay_saved_min: float
    passenger_minutes_original: int
    passenger_minutes_optimized: int
    passenger_minutes_saved: int
    fairness_original: float
    fairness_optimized: float
    train1_summary: TrainScheduleSummary
    train2_summary: TrainScheduleSummary
    station_comparison: List[ScheduleComparisonRow]
    original_conflicts: List[ConflictRecord]
    optimized_conflicts: List[ConflictRecord]
    recommendations: List[SchedulingRecommendation]
    limitations: List[str]
    original_train1_journey: List[StationJourneyPoint]
    optimized_train1_journey: List[StationJourneyPoint]
    original_train2_journey: List[StationJourneyPoint]
    optimized_train2_journey: List[StationJourneyPoint]
    recommended_apply_params: ApplyScheduleParams


def _fmt_time(minutes_from_0600: float) -> str:
    dt = datetime(2026, 1, 1, 6, 0) + timedelta(minutes=round(minutes_from_0600))
    return dt.strftime("%H:%M")


def _weather_max_buffer_multiplier(weather: WeatherCategory, current_mult: float) -> float:
    """Realistic weather-aware upper bound for additional corridor recovery buffer."""
    cap = {
        "Clear": 2.0,
        "Rain": 1.6,
        "Fog": 1.4,
        "Storm": 1.2,
    }.get(weather, 1.4)
    return max(current_mult, cap)


def _detect_conflicts_with_headway(
    t1_journey: List[StationJourneyPoint],
    t2_journey: List[StationJourneyPoint],
    min_headway_min: float,
    t2_dep_shift: float = 0.0,
) -> tuple[List[ConflictRecord], List[float]]:
    conflicts: List[ConflictRecord] = []
    gaps: List[float] = []
    t1_sched = TRAINS["12727_GODAVARI_EXP"]["schedule"]
    t2_sched = TRAINS["17240_VSKP_RJY_PASS"]["schedule"]

    for p1, p2 in zip(t1_journey, t2_journey):
        t1_arr = t1_sched[p1.station_code]["arr"] + p1.predicted_delay_min
        t2_arr = t2_sched[p2.station_code]["arr"] + t2_dep_shift + p2.predicted_delay_min
        gap = round(abs(t2_arr - t1_arr), 1)
        gaps.append(gap)

        if gap < min_headway_min:
            ctype = "Platform Occupancy Overlap" if gap < 4.5 else "Headway Separation Conflict"
            severity = "HIGH" if gap < 5.0 else "MEDIUM"
            conflicts.append(
                ConflictRecord(
                    conflict_id=f"CONF-{p1.station_code}",
                    conflict_type=ctype,
                    affected_trains=["12727 Godavari Express", "17240 VSKP-RJY Passenger"],
                    station_or_section=f"{p1.station_name} ({p1.station_code})",
                    time_overlap_min=round(min_headway_min - gap, 1),
                    severity=severity,
                    potential_impact=(
                        f"Simulated arrival gap of {gap:.1f} min is below "
                        f"{min_headway_min:.0f} min safe headway threshold."
                    ),
                    recommended_human_review=(
                        "Simulation advisory: Section controller review recommended "
                        "for loop-line overtake or departure stagger."
                    ),
                    disclaimer="Prototype scheduling conflict check only — NOT a live signalling system.",
                )
            )
    return conflicts, gaps


def _score_candidate(
    policy: PriorityPolicy,
    t1_final: float,
    t2_final: float,
    conflicts_count: int,
    pax_minutes: int,
    fairness: float,
    dep_shift_abs: float,
) -> float:
    total_delay = t1_final + t2_final
    delay_score = max(0.0, 100.0 - total_delay * 1.15)
    t1_score = max(0.0, 100.0 - t1_final * 1.8)
    pax_score = max(0.0, 100.0 - pax_minutes / 900.0)
    conf_score = max(0.0, 100.0 - conflicts_count * 24.0)
    shift_penalty = dep_shift_abs * 0.9

    if policy == "EXPRESS_FIRST":
        raw = 0.40 * t1_score + 0.25 * delay_score + 0.20 * conf_score + 0.15 * pax_score
    elif policy == "PASSENGER_FIRST":
        raw = 0.45 * pax_score + 0.20 * fairness + 0.20 * delay_score + 0.15 * conf_score
    elif policy == "CONFLICT_FREE":
        raw = 0.45 * conf_score + 0.25 * delay_score + 0.15 * pax_score + 0.15 * fairness
    else:  # BALANCED_FAIRNESS
        raw = 0.30 * delay_score + 0.25 * pax_score + 0.25 * conf_score + 0.20 * fairness

    return round(max(0.0, min(100.0, raw - shift_penalty * 0.35)), 1)


def optimize_corridor_schedule(req: SmartScheduleRequest) -> SmartScheduleResponse:
    """
    Evaluate original corridor timetable against feasible departure-shift,
    halt-compression, weather-bounded buffer, and loop-holding candidates.
    """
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

    t1_orig, _ = propagate_journey(base_t1_req)
    t2_orig, _ = propagate_journey(base_t2_req)
    orig_conflicts, orig_gaps = _detect_conflicts_with_headway(
        t1_orig, t2_orig, req.min_safe_headway_min, t2_dep_shift=0.0
    )
    orig_pax = calculate_passenger_fairness(t1_orig, t2_orig, req.train1_passengers, req.train2_passengers)
    orig_score = _score_candidate(
        req.priority_policy,
        t1_orig[-1].predicted_delay_min,
        t2_orig[-1].predicted_delay_min,
        len(orig_conflicts),
        orig_pax.total_passenger_minutes_lost,
        orig_pax.fairness_score,
        0.0,
    )

    # Build constrained candidate search space (deterministic, no randomness)
    halt_options = [req.halt_duration_delta_min]
    if req.allow_halt_optimization:
        for delta in (-1.0, -2.0):
            if delta < req.halt_duration_delta_min:
                halt_options.append(max(-3.0, delta))
        if req.halt_duration_delta_min > 0:
            halt_options.append(0.0)
    halt_options = sorted(set(round(h, 1) for h in halt_options))

    buf_mult_options = [round(req.recovery_buffer_multiplier, 2)]
    max_buf_mult = _weather_max_buffer_multiplier(req.weather_category, req.recovery_buffer_multiplier)
    if req.allow_buffer_optimization and max_buf_mult > req.recovery_buffer_multiplier:
        mid = round((req.recovery_buffer_multiplier + max_buf_mult) / 2.0, 2)
        buf_mult_options.extend([mid, round(max_buf_mult, 2)])
    buf_mult_options = sorted(set(buf_mult_options))

    shift_options = [0.0]
    if req.allow_departure_shift and req.max_departure_shift_min > 0:
        max_s = round(req.max_departure_shift_min, 1)
        for s in (2.0, 4.0, 6.0, 8.0, 10.0, 15.0):
            if s <= max_s:
                shift_options.append(s)
        if max_s not in shift_options:
            shift_options.append(max_s)

    hold_options: List[tuple[str, float]] = [("TUNI", 0.0)]
    if orig_conflicts and req.priority_policy in {"EXPRESS_FIRST", "CONFLICT_FREE"}:
        hold_options.append(("DVD", 2.0))
        hold_options.append(("TUNI", 3.0))

    # Best candidate starts as Original
    best = {
        "score": orig_score,
        "t1": t1_orig,
        "t2": t2_orig,
        "conflicts": orig_conflicts,
        "gaps": orig_gaps,
        "pax": orig_pax,
        "buf_mult": req.recovery_buffer_multiplier,
        "halt_delta": req.halt_duration_delta_min,
        "t2_shift": 0.0,
        "hold_station": "TUNI",
        "hold_min": 0.0,
        "is_original": True,
    }

    for buf_mult in buf_mult_options:
        for halt_delta in halt_options:
            c1_req = base_t1_req.model_copy(
                update={
                    "recovery_buffer_multiplier": buf_mult,
                    "halt_duration_delta_min": halt_delta,
                }
            )
            c2_req = base_t2_req.model_copy(
                update={
                    "recovery_buffer_multiplier": buf_mult,
                    "halt_duration_delta_min": halt_delta,
                }
            )
            j1, _ = propagate_journey(c1_req)

            for hold_station, hold_min in hold_options:
                extra_holds = {hold_station: hold_min} if hold_min > 0 else {}
                j2, _ = propagate_journey(c2_req, extra_holds=extra_holds)
                pax = calculate_passenger_fairness(j1, j2, req.train1_passengers, req.train2_passengers)

                for shift in shift_options:
                    confs, gaps = _detect_conflicts_with_headway(
                        j1, j2, req.min_safe_headway_min, t2_dep_shift=shift
                    )
                    # Penalize unnecessary departure shift if no conflict exists
                    effective_shift_pen = shift if (len(confs) < len(orig_conflicts) or shift == 0) else shift * 2.2
                    score = _score_candidate(
                        req.priority_policy,
                        j1[-1].predicted_delay_min,
                        j2[-1].predicted_delay_min,
                        len(confs),
                        pax.total_passenger_minutes_lost,
                        pax.fairness_score,
                        effective_shift_pen,
                    )
                    if score > best["score"] + 0.05:
                        best = {
                            "score": score,
                            "t1": j1,
                            "t2": j2,
                            "conflicts": confs,
                            "gaps": gaps,
                            "pax": pax,
                            "buf_mult": buf_mult,
                            "halt_delta": halt_delta,
                            "t2_shift": shift,
                            "hold_station": hold_station,
                            "hold_min": hold_min,
                            "is_original": False,
                        }

    t1_opt: List[StationJourneyPoint] = best["t1"]
    t2_opt: List[StationJourneyPoint] = best["t2"]
    opt_conflicts: List[ConflictRecord] = best["conflicts"]
    opt_gaps: List[float] = best["gaps"]
    opt_pax = best["pax"]

    # Build per-station comparison table (for primary train 12727)
    station_comparison: List[ScheduleComparisonRow] = []
    for idx, st in enumerate(STATIONS):
        p_orig = t1_orig[idx]
        p_opt = t1_opt[idx]
        delay_saved = round(p_orig.predicted_delay_min - p_opt.predicted_delay_min, 1)
        orig_gap = orig_gaps[idx]
        opt_gap = opt_gaps[idx]
        c_orig = orig_gap < req.min_safe_headway_min
        c_opt = opt_gap < req.min_safe_headway_min

        notes = []
        if p_opt.halt_duration_min < p_orig.halt_duration_min:
            notes.append(f"Halt {p_orig.halt_duration_min:.0f}m→{p_opt.halt_duration_min:.0f}m")
        if p_opt.recovery_buffer_min > p_orig.recovery_buffer_min:
            notes.append(f"Buffer +{p_opt.recovery_buffer_min - p_orig.recovery_buffer_min:.1f}m")
        if c_orig and not c_opt:
            notes.append("Conflict cleared")
        elif delay_saved > 0:
            notes.append(f"-{delay_saved:.1f}m delay")
        if not notes:
            notes.append("No change needed" if p_opt.predicted_delay_min <= 1 else "Held by weather/slack limit")

        station_comparison.append(
            ScheduleComparisonRow(
                station_code=st["code"],
                station_name=st["name"],
                distance_km=st["km"],
                platforms=st["platforms"],
                has_loop=st["has_loop"],
                scheduled_arrival=p_orig.scheduled_arrival,
                scheduled_departure=p_orig.scheduled_departure,
                original_pred_arrival=p_orig.predicted_arrival,
                optimized_pred_arrival=p_opt.predicted_arrival,
                original_delay_min=p_orig.predicted_delay_min,
                optimized_delay_min=p_opt.predicted_delay_min,
                delay_saved_min=delay_saved,
                original_halt_min=p_orig.halt_duration_min,
                optimized_halt_min=p_opt.halt_duration_min,
                original_buffer_min=p_orig.recovery_buffer_min,
                optimized_buffer_min=p_opt.recovery_buffer_min,
                original_recovery_min=p_orig.recovery_amount_min,
                optimized_recovery_min=p_opt.recovery_amount_min,
                headway_gap_original_min=orig_gap,
                headway_gap_optimized_min=opt_gap,
                conflict_original=c_orig,
                conflict_optimized=c_opt,
                action_note="; ".join(notes),
            )
        )

    # Shift Train 2 ETA display if a departure shift was applied
    t2_sched_dest = TRAINS["17240_VSKP_RJY_PASS"]["schedule"]["RJY"]["arr"]
    t2_opt_dest_eta = _fmt_time(t2_sched_dest + best["t2_shift"] + t2_opt[-1].predicted_delay_min)

    t1_summary = TrainScheduleSummary(
        train_id="12727_GODAVARI_EXP",
        train_name=TRAINS["12727_GODAVARI_EXP"]["name"],
        priority=1,
        passengers=req.train1_passengers,
        scheduled_dest_eta=t1_orig[-1].scheduled_arrival,
        original_dest_eta=t1_orig[-1].predicted_arrival,
        optimized_dest_eta=t1_opt[-1].predicted_arrival,
        original_dest_delay_min=t1_orig[-1].predicted_delay_min,
        optimized_dest_delay_min=t1_opt[-1].predicted_delay_min,
        delay_saved_min=round(t1_orig[-1].predicted_delay_min - t1_opt[-1].predicted_delay_min, 1),
        departure_shift_min=0.0,
        original_absorbed_min=round(sum(p.recovery_amount_min for p in t1_orig), 1),
        optimized_absorbed_min=round(sum(p.recovery_amount_min for p in t1_opt), 1),
        original_recovery_stations=sum(1 for p in t1_orig if p.recovery_amount_min > 0),
        optimized_recovery_stations=sum(1 for p in t1_opt if p.recovery_amount_min > 0),
    )

    t2_summary = TrainScheduleSummary(
        train_id="17240_VSKP_RJY_PASS",
        train_name=TRAINS["17240_VSKP_RJY_PASS"]["name"],
        priority=2,
        passengers=req.train2_passengers,
        scheduled_dest_eta=t2_orig[-1].scheduled_arrival,
        original_dest_eta=t2_orig[-1].predicted_arrival,
        optimized_dest_eta=t2_opt_dest_eta,
        original_dest_delay_min=t2_orig[-1].predicted_delay_min,
        optimized_dest_delay_min=t2_opt[-1].predicted_delay_min,
        delay_saved_min=round(t2_orig[-1].predicted_delay_min - t2_opt[-1].predicted_delay_min, 1),
        departure_shift_min=best["t2_shift"],
        original_absorbed_min=round(sum(p.recovery_amount_min for p in t2_orig), 1),
        optimized_absorbed_min=round(sum(p.recovery_amount_min for p in t2_opt), 1),
        original_recovery_stations=sum(1 for p in t2_orig if p.recovery_amount_min > 0),
        optimized_recovery_stations=sum(1 for p in t2_opt if p.recovery_amount_min > 0),
    )

    total_orig_delay = round(t1_orig[-1].predicted_delay_min + t2_orig[-1].predicted_delay_min, 1)
    total_opt_delay = round(t1_opt[-1].predicted_delay_min + t2_opt[-1].predicted_delay_min, 1)
    total_saved = round(total_orig_delay - total_opt_delay, 1)
    pax_saved = orig_pax.total_passenger_minutes_lost - opt_pax.total_passenger_minutes_lost
    conflicts_resolved = max(0, len(orig_conflicts) - len(opt_conflicts))

    recommendations: List[SchedulingRecommendation] = []
    if best["buf_mult"] > req.recovery_buffer_multiplier:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-BUF",
                category="Buffer Allocation",
                title=f"Increase recovery buffer multiplier ({req.recovery_buffer_multiplier:.2f}× → {best['buf_mult']:.2f}×)",
                explanation=(
                    f"Weather-bounded slack allocation under {req.weather_category} "
                    f"improves recovery windows at junction stations (TUNI, SLO, RJY)."
                ),
                expected_impact=f"Saves ~{max(0.0, total_saved):.1f}m combined destination delay.",
                severity="high" if total_saved >= 3 else "medium",
            )
        )
    if best["halt_delta"] < req.halt_duration_delta_min:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-HALT",
                category="Halt Optimization",
                title=f"Compress discretionary station halts ({req.halt_duration_delta_min:+.0f}m → {best['halt_delta']:+.0f}m)",
                explanation=(
                    "Trims excess dwell at intermediate stations while keeping at least 1 minute minimum halt "
                    "to reduce downstream propagation."
                ),
                expected_impact="Improves corridor throughput and ETA reliability.",
                severity="medium",
            )
        )
    if best["t2_shift"] > 0:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-SHIFT",
                category="Departure Shift",
                title=f"Stagger 17240 Passenger departure by +{best['t2_shift']:.0f} min",
                explanation=(
                    f"Shifting the lower-priority passenger service departure reduces headway overlap "
                    f"against 12727 Godavari Express under the {req.min_safe_headway_min:.0f}m safe headway threshold."
                ),
                expected_impact=f"Resolves {conflicts_resolved} simulated headway conflict(s).",
                severity="high" if conflicts_resolved > 0 else "info",
            )
        )
    if best["hold_min"] > 0:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-HOLD",
                category="Conflict Resolution",
                title=f"Apply {best['hold_min']:.0f}m loop-line hold at {best['hold_station']}",
                explanation=(
                    f"Uses existing loop infrastructure at {best['hold_station']} to sequence trains "
                    "and protect express priority."
                ),
                expected_impact="Clears tight block separation at downstream single-loop sections.",
                severity="medium",
            )
        )
    if req.weather_category in {"Fog", "Storm"}:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-WEATHER",
                category="Weather",
                title=f"{req.weather_category} cap limits maximum recoverable slack ({max_buf_mult:.1f}×)",
                explanation=(
                    f"Adverse {req.weather_category.lower()} penalties limit feasible speed-up recovery. "
                    "Full delay elimination may require operational holding or manual controller intervention."
                ),
                expected_impact="Prevents unrealistic over-optimistic timetable promises.",
                severity="info",
            )
        )
    if not recommendations:
        recommendations.append(
            SchedulingRecommendation(
                id="REC-NONE",
                category="Priority",
                title="Current timetable is already optimal under given constraints",
                explanation=(
                    "No allowed departure shift, halt adjustment, or buffer multiplier improved the "
                    f"{req.priority_policy} objective score over the baseline."
                ),
                expected_impact="Maintain current schedule and monitor corridor updates.",
                severity="info",
            )
        )

    limitations = [
        "SIMULATION MODE — recommendations are decision-support estimates, NOT live railway signalling or control commands.",
        "Single-corridor model (VSKP–RJY, 2 trains); excludes freight paths, junction cross-traffic, and crew rostering.",
        f"Buffer optimization is capped at {max_buf_mult:.1f}× under {req.weather_category} to stay physically plausible.",
        "No live GPS telemetry; passenger counts and headway thresholds are synthetic simulation assumptions.",
    ]

    status_msg = (
        f"Optimized schedule improves score from {orig_score:.1f} to {best['score']:.1f} "
        f"(saved {total_saved:.1f}m combined delay, resolved {conflicts_resolved} conflict(s))."
        if not best["is_original"]
        else "Current schedule retained — no allowed adjustment improved the selected objective."
    )

    return SmartScheduleResponse(
        data_mode=DATA_MODE_LABEL,
        priority_policy=req.priority_policy,
        optimization_applied=not best["is_original"],
        status_message=status_msg,
        score_original=orig_score,
        score_optimized=best["score"],
        conflicts_original_count=len(orig_conflicts),
        conflicts_optimized_count=len(opt_conflicts),
        conflicts_resolved_count=conflicts_resolved,
        total_delay_original_min=total_orig_delay,
        total_delay_optimized_min=total_opt_delay,
        total_delay_saved_min=total_saved,
        passenger_minutes_original=orig_pax.total_passenger_minutes_lost,
        passenger_minutes_optimized=opt_pax.total_passenger_minutes_lost,
        passenger_minutes_saved=pax_saved,
        fairness_original=orig_pax.fairness_score,
        fairness_optimized=opt_pax.fairness_score,
        train1_summary=t1_summary,
        train2_summary=t2_summary,
        station_comparison=station_comparison,
        original_conflicts=orig_conflicts,
        optimized_conflicts=opt_conflicts,
        recommendations=recommendations,
        limitations=limitations,
        original_train1_journey=t1_orig,
        optimized_train1_journey=t1_opt,
        original_train2_journey=t2_orig,
        optimized_train2_journey=t2_opt,
        recommended_apply_params=ApplyScheduleParams(
            train1_start_station=req.train1_start_station,
            train1_initial_delay_min=req.train1_initial_delay_min,
            train2_start_station=req.train2_start_station,
            train2_initial_delay_min=req.train2_initial_delay_min,
            recovery_buffer_multiplier=best["buf_mult"],
            halt_duration_delta_min=best["halt_delta"],
            custom_hold_station=best["hold_station"],
            custom_hold_min=best["hold_min"],
            weather_category=req.weather_category,
            rainfall_mm=req.rainfall_mm,
            fog_severity=req.fog_severity,
            time_of_travel=req.time_of_travel,
            day_of_week=req.day_of_week,
        ),
    )
