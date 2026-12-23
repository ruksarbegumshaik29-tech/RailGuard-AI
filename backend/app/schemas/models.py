"""Pydantic schemas for RAILGUARD AI API."""

from __future__ import annotations
import re
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator

WeatherCategory = Literal["Clear", "Rain", "Fog", "Storm"]
TimeOfTravel = Literal["Morning", "Afternoon", "Evening", "Night"]
DayOfWeekType = Literal["Weekday", "Weekend"]


class PredictRequest(BaseModel):
    train_id: str = Field(default="12727_GODAVARI_EXP")
    station_code: str = Field(default="DVD")
    previous_delay_min: float = Field(default=25.0, ge=0, le=240)
    weather_category: WeatherCategory = "Fog"
    rainfall_mm: float = Field(default=0.0, ge=0, le=200)
    fog_severity: float = Field(default=0.75, ge=0, le=1.0)
    scheduled_travel_time_min: float = Field(default=18.0, ge=5, le=120)
    actual_simulated_travel_time_min: float = Field(default=24.0, ge=5, le=180)
    halt_duration_min: float = Field(default=2.0, ge=0, le=45)
    recovery_buffer_min: float = Field(default=2.0, ge=0, le=30)
    time_of_travel: TimeOfTravel = "Morning"
    day_of_week: DayOfWeekType = "Weekday"


class FactorContribution(BaseModel):
    factor: str
    input_value: str
    global_importance_pct: float
    local_impact_min: float
    attribution_type: Literal["Model Feature Importance + Local Sensitivity", "Rule-Based Domain Context"]
    explanation: str


class ModelMetricsResponse(BaseModel):
    model_name: str
    model_label: str
    dataset_label: str
    dataset_size: int
    train_size: int
    test_size: int
    split_method: str
    mae_min: float
    rmse_min: float
    r2_score: float
    baseline_dummy_mae_min: float
    baseline_dummy_rmse_min: float
    feature_importances: Dict[str, float]
    limitations: List[str]


class PredictResponse(BaseModel):
    data_mode: str
    model_name: str
    model_label: str
    train_id: str
    station_code: str
    predicted_next_delay_min: float
    delay_change_min: float
    uncertainty_std_min: float
    confidence_interval_min: List[float]
    prediction_explanation: str
    contributing_factors: List[FactorContribution]
    model_metrics: ModelMetricsResponse
    limitations: List[str]


class RippleRequest(BaseModel):
    train_id: str = "12727_GODAVARI_EXP"
    start_station_code: str = "DVD"
    initial_delay_min: float = Field(default=25.0, ge=0, le=240)
    weather_category: WeatherCategory = "Fog"
    rainfall_mm: float = Field(default=0.0, ge=0, le=200)
    fog_severity: float = Field(default=0.75, ge=0, le=1.0)
    recovery_buffer_multiplier: float = Field(default=1.0, ge=0.2, le=2.5)
    halt_duration_delta_min: float = Field(default=0.0, ge=-3, le=15)
    time_of_travel: TimeOfTravel = "Morning"
    day_of_week: DayOfWeekType = "Weekday"


class StationJourneyPoint(BaseModel):
    station_code: str
    station_name: str
    distance_km: int
    scheduled_arrival: str
    predicted_arrival: str
    scheduled_departure: str
    predicted_departure: str
    scheduled_travel_time_min: float
    simulated_travel_time_min: float
    halt_duration_min: float
    recovery_buffer_min: float
    current_delay_min: float
    ml_predicted_next_delay_min: float
    additional_simulated_delay_min: float
    predicted_delay_min: float
    recovery_amount_min: float
    delay_increase_min: float
    recovery_opportunity_score: float
    station_impact_status: Literal["On Time", "Recovered", "Minor Delay", "Moderate Delay", "Severe Bottleneck"]
    recovery_reason: str


class DelayDNAFingerprint(BaseModel):
    fingerprint_id: str
    original_delay_source: str
    propagation_intensity_score: float
    total_accumulated_delay_min: float
    major_bottlenecks: List[str]
    recovery_stations: List[str]
    other_trains_affected: List[str]
    station_signature: List[Dict[str, float | str]]


class RippleResponse(BaseModel):
    data_mode: str
    train_id: str
    train_name: str
    journey: List[StationJourneyPoint]
    delay_dna: DelayDNAFingerprint
    total_propagated_delay_min: float
    total_delay_absorbed_min: float = 0.0
    recovery_stations_count: int = 0
    recovery_stations_total: int = 0
    affected_stations_count: int
    recovery_buffer_utilization_pct: float


class ObjectiveWeights(BaseModel):
    delay_weight: float = Field(default=0.35, ge=0, le=1)
    passenger_weight: float = Field(default=0.35, ge=0, le=1)
    conflict_weight: float = Field(default=0.20, ge=0, le=1)
    buffer_weight: float = Field(default=0.10, ge=0, le=1)


class SimulateRequest(BaseModel):
    scenario_name: str = "OPERATION: THE FOG RIPPLE"
    train1_start_station: str = "DVD"
    train1_initial_delay_min: float = Field(default=25.0, ge=0, le=240)
    train1_passengers: int = Field(default=1200, ge=50, le=3000)
    train2_start_station: str = "VSKP"
    train2_initial_delay_min: float = Field(default=6.0, ge=0, le=240)
    train2_passengers: int = Field(default=850, ge=50, le=3000)
    weather_category: WeatherCategory = "Fog"
    rainfall_mm: float = Field(default=5.0, ge=0, le=200)
    fog_severity: float = Field(default=0.8, ge=0, le=1.0)
    recovery_buffer_multiplier: float = Field(default=1.0, ge=0.2, le=2.5)
    halt_duration_delta_min: float = Field(default=0.0, ge=-3, le=15)
    time_of_travel: TimeOfTravel = "Morning"
    day_of_week: DayOfWeekType = "Weekday"
    custom_hold_station: str = "TUNI"
    custom_hold_min: float = Field(default=3.0, ge=0, le=20)
    objective_weights: ObjectiveWeights = Field(default_factory=ObjectiveWeights)


class ConflictRecord(BaseModel):
    conflict_id: str
    conflict_type: Literal["Headway Separation Conflict", "Platform Occupancy Overlap"]
    affected_trains: List[str]
    station_or_section: str
    time_overlap_min: float
    severity: Literal["HIGH", "MEDIUM"]
    potential_impact: str
    recommended_human_review: str
    disclaimer: str


class StrategyEvaluation(BaseModel):
    strategy_id: str
    strategy_name: str
    description: str
    final_delay_train1_min: float
    final_delay_train2_min: float
    total_propagated_delay_min: float
    delay_reduction_min: float
    passenger_minutes_lost: int
    estimated_affected_passengers: int
    other_train_impact_min: float
    potential_conflicts_count: int
    recovery_buffer_usage_pct: float
    fairness_score: float
    objective_score: float
    score_breakdown: Dict[str, float]
    trade_offs: str
    recommended_in_simulation: bool
    flagged_by_incident: bool = False


class PassengerImpactSummary(BaseModel):
    assumption_label: str
    total_passenger_minutes_lost: int
    train1_passenger_minutes: int
    train2_passenger_minutes: int
    priority_service_impact_pct: float
    other_train_impact_pct: float
    fairness_score: float
    per_station_impact: List[Dict[str, str | int | float]]


class SimulateResponse(BaseModel):
    data_mode: str
    scenario_name: str
    train1_journey: List[StationJourneyPoint]
    train2_journey: List[StationJourneyPoint]
    baseline_train1_journey: List[StationJourneyPoint]
    delay_dna: DelayDNAFingerprint
    conflicts: List[ConflictRecord]
    strategies: List[StrategyEvaluation]
    passenger_impact: PassengerImpactSummary
    active_incidents_count: int
    incident_warning: Optional[str] = None
    total_delay_absorbed_min: float = 0.0
    recovery_stations_count: int = 0
    recovery_stations_total: int = 0
    recovery_buffer_utilization_pct: float = 0.0


class IncidentCreateRequest(BaseModel):
    station_code: str
    incident_type: Literal[
        "Track obstruction",
        "Technical failure",
        "Weather disruption",
        "Emergency",
        "Other simulated incident",
    ]
    severity: Literal["CRITICAL", "HIGH", "MODERATE"]
    description: str = Field(..., min_length=5, max_length=400)
    reported_by: str = "Controller (Simulated)"


class IncidentResponse(BaseModel):
    id: int
    station_code: str
    affected_segment: str
    affected_trains: List[str]
    incident_type: str
    severity: str
    description: str
    reported_by: str
    status: str
    human_assessment_required: bool
    suspends_recovery_suggestions: bool
    ml_model_used: bool
    created_at: str


# --- Authentication Schemas ---

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MOBILE_REGEX = re.compile(r"^(?:\+91)?[6-9]\d{9}$")


def _validate_strong_password(v: str) -> str:
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters long.")
    if not re.search(r"[A-Z]", v):
        raise ValueError("Password must contain at least one uppercase letter.")
    if not re.search(r"[a-z]", v):
        raise ValueError("Password must contain at least one lowercase letter.")
    if not re.search(r"\d", v):
        raise ValueError("Password must contain at least one digit.")
    return v


class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., max_length=150)
    mobile_number: str = Field(..., max_length=20)
    state: str = Field(..., min_length=2, max_length=80)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        val = v.strip().lower()
        if not EMAIL_REGEX.match(val):
            raise ValueError("Please enter a valid email address.")
        return val

    @field_validator("mobile_number")
    @classmethod
    def check_mobile(cls, v: str) -> str:
        cleaned = re.sub(r"[\s\-]", "", v.strip())
        if not MOBILE_REGEX.match(cleaned):
            raise ValueError("Please enter a valid 10-digit Indian mobile number (e.g., 9876543210).")
        return cleaned[-10:]

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_strong_password(v)

    @field_validator("confirm_password")
    @classmethod
    def check_confirm_password(cls, v: str, info) -> str:
        pwd = info.data.get("password")
        if pwd is not None and v != pwd:
            raise ValueError("Confirm Password must match Password.")
        return v


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=150)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return v.strip().lower()


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., max_length=150)
    mobile_number: str = Field(..., max_length=20)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("mobile_number")
    @classmethod
    def check_mobile(cls, v: str) -> str:
        cleaned = re.sub(r"[\s\-]", "", v.strip())
        if not MOBILE_REGEX.match(cleaned):
            raise ValueError("Please enter a valid 10-digit Indian mobile number.")
        return cleaned[-10:]

    @field_validator("new_password")
    @classmethod
    def check_new_password(cls, v: str) -> str:
        return _validate_strong_password(v)

    @field_validator("confirm_password")
    @classmethod
    def check_confirm(cls, v: str, info) -> str:
        pwd = info.data.get("new_password")
        if pwd is not None and v != pwd:
            raise ValueError("Confirm Password must match New Password.")
        return v


class UserPublic(BaseModel):
    id: int
    full_name: str
    email: str
    mobile_number: str
    state: str
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic
    message: str
