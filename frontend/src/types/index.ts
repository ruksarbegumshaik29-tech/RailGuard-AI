export type WeatherCategory = "Clear" | "Rain" | "Fog" | "Storm";
export type TimeOfTravel = "Morning" | "Afternoon" | "Evening" | "Night";
export type DayOfWeekType = "Weekday" | "Weekend";

export interface ObjectiveWeights {
  delay_weight: number;
  passenger_weight: number;
  conflict_weight: number;
  buffer_weight: number;
}

export interface PredictRequest {
  train_id: string;
  station_code: string;
  previous_delay_min: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  scheduled_travel_time_min: number;
  actual_simulated_travel_time_min: number;
  halt_duration_min: number;
  recovery_buffer_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
}

export interface SimulateRequest {
  scenario_name: string;
  train1_start_station: string;
  train1_initial_delay_min: number;
  train1_passengers: number;
  train2_start_station: string;
  train2_initial_delay_min: number;
  train2_passengers: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
  custom_hold_station?: string;
  custom_hold_min?: number;
  objective_weights?: ObjectiveWeights;
}

export interface IncidentCreateRequest {
  station_code: string;
  incident_type: string;
  severity: string;
  description: string;
  reported_by?: string;
}

export type NavSection =
  | "dashboard"
  | "train-search"
  | "digital-twin"
  | "ai-analysis"
  | "explainable-ai"
  | "delay-dna"
  | "multi-station"
  | "recovery-prediction"
  | "smart-scheduling"
  | "what-if"
  | "recovery-arena"
  | "passenger-impact";

export interface ModelMetrics {
  model_name: string;
  model_label: string;
  dataset_label: string;
  dataset_size: number;
  train_size: number;
  test_size: number;
  split_method: string;
  mae_min: number;
  rmse_min: number;
  r2_score: number;
  baseline_dummy_mae_min: number;
  baseline_dummy_rmse_min: number;
  feature_importances: Record<string, number>;
  limitations: string[];
}

export interface FactorContribution {
  factor: string;
  input_value: string;
  global_importance_pct: number;
  local_impact_min: number;
  attribution_type: string;
  explanation: string;
}

export interface PredictResponse {
  data_mode: string;
  model_name: string;
  model_label: string;
  train_id: string;
  station_code: string;
  predicted_next_delay_min: number;
  delay_change_min: number;
  uncertainty_std_min: number;
  confidence_interval_min: number[];
  prediction_explanation: string;
  contributing_factors: FactorContribution[];
  model_metrics: ModelMetrics;
  limitations: string[];
}

export interface StationJourneyPoint {
  station_code: string;
  station_name: string;
  distance_km: number;
  scheduled_arrival: string;
  predicted_arrival: string;
  scheduled_departure: string;
  predicted_departure: string;
  scheduled_travel_time_min: number;
  simulated_travel_time_min: number;
  halt_duration_min: number;
  recovery_buffer_min: number;
  current_delay_min: number;
  ml_predicted_next_delay_min: number;
  additional_simulated_delay_min: number;
  predicted_delay_min: number;
  recovery_amount_min: number;
  delay_increase_min: number;
  recovery_opportunity_score: number;
  station_impact_status: "On Time" | "Recovered" | "Minor Delay" | "Moderate Delay" | "Severe Bottleneck";
  recovery_reason: string;
}

export interface DelayDNAFingerprint {
  fingerprint_id: string;
  original_delay_source: string;
  propagation_intensity_score: number;
  total_accumulated_delay_min: number;
  major_bottlenecks: string[];
  recovery_stations: string[];
  other_trains_affected: string[];
  station_signature: Array<{
    station: string;
    delay: number;
    delta: number;
    recovery: number;
  }>;
}

export interface ConflictRecord {
  conflict_id: string;
  conflict_type: string;
  affected_trains: string[];
  station_or_section: string;
  time_overlap_min: number;
  severity: "HIGH" | "MEDIUM";
  potential_impact: string;
  recommended_human_review: string;
  disclaimer: string;
}

export interface StrategyEvaluation {
  strategy_id: string;
  strategy_name: string;
  description: string;
  final_delay_train1_min: number;
  final_delay_train2_min: number;
  total_propagated_delay_min: number;
  delay_reduction_min: number;
  passenger_minutes_lost: number;
  estimated_affected_passengers: number;
  other_train_impact_min: number;
  potential_conflicts_count: number;
  recovery_buffer_usage_pct: number;
  fairness_score: number;
  objective_score: number;
  score_breakdown: Record<string, number>;
  trade_offs: string;
  recommended_in_simulation: boolean;
  flagged_by_incident: boolean;
}

export interface PassengerImpactSummary {
  assumption_label: string;
  total_passenger_minutes_lost: number;
  train1_passenger_minutes: number;
  train2_passenger_minutes: number;
  priority_service_impact_pct: number;
  other_train_impact_pct: number;
  fairness_score: number;
  per_station_impact: Array<{
    station: string;
    station_name: string;
    exp_delay: number;
    pass_delay: number;
    passenger_minutes: number;
  }>;
}

export interface SimulateResponse {
  data_mode: string;
  scenario_name: string;
  train1_journey: StationJourneyPoint[];
  train2_journey: StationJourneyPoint[];
  baseline_train1_journey: StationJourneyPoint[];
  delay_dna: DelayDNAFingerprint;
  conflicts: ConflictRecord[];
  strategies: StrategyEvaluation[];
  passenger_impact: PassengerImpactSummary;
  active_incidents_count: number;
  incident_warning?: string | null;
  total_delay_absorbed_min?: number;
  recovery_stations_count?: number;
  recovery_stations_total?: number;
  recovery_buffer_utilization_pct?: number;
}

export interface IncidentRecord {
  id: number;
  station_code: string;
  affected_segment: string;
  affected_trains: string[];
  incident_type: string;
  severity: string;
  description: string;
  reported_by: string;
  status: string;
  human_assessment_required: boolean;
  suspends_recovery_suggestions: boolean;
  ml_model_used: boolean;
  created_at: string;
}

export interface UserPublic {
  id: number;
  full_name: string;
  email: string;
  mobile_number: string;
  state: string;
  created_at: string;
}

export interface SignupRequest {
  full_name: string;
  email: string;
  mobile_number: string;
  state: string;
  password: string;
  confirm_password: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface ForgotPasswordRequest {
  email: string;
  mobile_number: string;
  new_password: string;
  confirm_password: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserPublic;
  message: string;
}

export interface ApiMessageResponse {
  status: string;
  message: string;
}

export interface StationRecord {
  code: string;
  name: string;
  distance_km: number;
  platforms: number;
  has_loop: number;
  characteristics: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface TrainRecord {
  id: string;
  name: string;
  train_number?: string;
  priority: number;
  departure_time: string;
  assumed_passengers: number;
  service_type: string;
}

export interface TrackedRouteStation extends StationJourneyPoint {
  latitude: number | null;
  longitude: number | null;
  platforms?: number;
  has_loop?: number;
}

export interface TrainTrackingPosition {
  latitude: number;
  longitude: number;
  distance_km: number;
  delay_min: number;
  segment_progress: number;
  between_stations: string;
}

export interface TrainPassengerImpactEstimate {
  assumed_passengers: number;
  current_delay_min: number;
  passenger_minutes_lost: number;
  severity: "Low" | "Moderate" | "High" | string;
  assumption_note: string;
}

export interface TrainTrackingResponse {
  data_mode: string;
  tracking_mode: string;
  live_gps_available: boolean;
  simulated_timestamp?: string;
  coordinate_source?: string;
  start_station_code?: string;
  train: TrainRecord;
  current_index: number;
  segment_progress?: number;
  progress_pct: number;
  distance_covered_km?: number;
  total_distance_km?: number;
  movement_status: string;
  train_position?: TrainTrackingPosition;
  passenger_impact_estimate?: TrainPassengerImpactEstimate;
  previous_station: TrackedRouteStation | null;
  current_station: TrackedRouteStation;
  next_station: TrackedRouteStation | null;
  destination_station: TrackedRouteStation;
  recovery_buffer_utilization_pct: number;
  total_delay_absorbed_min?: number;
  recovery_stations_count?: number;
  recovery_stations_total?: number;
  route: TrackedRouteStation[];
}

export interface TrainTrackingHistoryRecord {
  id: number;
  train_id: string;
  station_code: string;
  previous_station_code: string | null;
  next_station_code: string | null;
  latitude: number;
  longitude: number;
  progress_pct: number;
  delay_min: number;
  movement_status: string;
  tracking_mode: string;
  created_at: string;
}

export interface RippleRequest {
  train_id: string;
  start_station_code: string;
  initial_delay_min: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
}

export interface RippleResponse {
  data_mode: string;
  train_id: string;
  train_name: string;
  journey: StationJourneyPoint[];
  delay_dna: DelayDNAFingerprint;
  total_propagated_delay_min: number;
  total_delay_absorbed_min?: number;
  recovery_stations_count?: number;
  recovery_stations_total?: number;
  affected_stations_count: number;
  recovery_buffer_utilization_pct: number;
}

export interface SimulationHistoryRecord {
  id: number;
  scenario_name: string;
  train1_delay_min: number;
  weather: string;
  recommended_strategy: string;
  passenger_minutes_lost: number;
  created_at: string;
}

export interface PredictionHistoryRecord {
  id: number;
  train_id: string;
  station_code: string;
  previous_delay_min: number;
  weather_category: string;
  rainfall_mm: number;
  fog_severity: number;
  predicted_next_delay_min: number;
  delay_change_min: number;
  uncertainty_std_min: number;
  ci_low_min: number;
  ci_high_min: number;
  model_name: string;
  created_at: string;
}

export interface DelayDNAHistoryRecord {
  id: number;
  fingerprint_id: string;
  train_id: string;
  original_delay_source: string;
  weather_category: string;
  propagation_intensity_score: number;
  total_accumulated_delay_min: number;
  major_bottlenecks: string[];
  recovery_stations: string[];
  created_at: string;
}

export interface RecoveryPlanRecord {
  id: number;
  scenario_id: number | null;
  scenario_name: string;
  strategy_id: string;
  strategy_name: string;
  final_delay_train1_min: number;
  final_delay_train2_min: number;
  total_propagated_delay_min: number;
  delay_reduction_min: number;
  passenger_minutes_lost: number;
  fairness_score: number;
  objective_score: number;
  recommended: boolean;
  created_at: string;
}

export interface DashboardSummary {
  data_mode: string;
  model_label: string;
  model_metrics: {
    model_name: string;
    mae_min: number;
    rmse_min: number;
    r2_score: number;
    dataset_size: number;
  };
  counts: {
    stations: number;
    trains: number;
    simulations: number;
    predictions: number;
    delay_dna_records: number;
    recovery_plans: number;
    what_if_runs: number;
    active_incidents: number;
  };
  database: {
    dialect: string;
    orm: string;
    migrations: string;
    configured_via_env: boolean;
    tables_count: number;
    url_scheme: string;
  };
}

export type PriorityPolicy =
  | "EXPRESS_FIRST"
  | "BALANCED_FAIRNESS"
  | "PASSENGER_FIRST"
  | "CONFLICT_FREE";

export interface SmartScheduleRequest {
  scenario_name?: string;
  train1_start_station: string;
  train1_initial_delay_min: number;
  train1_passengers: number;
  train2_start_station: string;
  train2_initial_delay_min: number;
  train2_passengers: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
  priority_policy: PriorityPolicy;
  allow_departure_shift: boolean;
  max_departure_shift_min: number;
  allow_halt_optimization: boolean;
  allow_buffer_optimization: boolean;
  min_safe_headway_min: number;
}

export interface ScheduleComparisonRow {
  station_code: string;
  station_name: string;
  distance_km: number;
  platforms: number;
  has_loop: boolean;
  scheduled_arrival: string;
  scheduled_departure: string;
  original_pred_arrival: string;
  optimized_pred_arrival: string;
  original_delay_min: number;
  optimized_delay_min: number;
  delay_saved_min: number;
  original_halt_min: number;
  optimized_halt_min: number;
  original_buffer_min: number;
  optimized_buffer_min: number;
  original_recovery_min: number;
  optimized_recovery_min: number;
  headway_gap_original_min: number;
  headway_gap_optimized_min: number;
  conflict_original: boolean;
  conflict_optimized: boolean;
  action_note: string;
}

export interface TrainScheduleSummary {
  train_id: string;
  train_name: string;
  priority: number;
  passengers: number;
  scheduled_dest_eta: string;
  original_dest_eta: string;
  optimized_dest_eta: string;
  original_dest_delay_min: number;
  optimized_dest_delay_min: number;
  delay_saved_min: number;
  departure_shift_min: number;
  original_absorbed_min: number;
  optimized_absorbed_min: number;
  original_recovery_stations: number;
  optimized_recovery_stations: number;
}

export interface SchedulingRecommendation {
  id: string;
  category: string;
  title: string;
  explanation: string;
  expected_impact: string;
  severity: "high" | "medium" | "info";
}

export interface ApplyScheduleParams {
  train1_start_station: string;
  train1_initial_delay_min: number;
  train2_start_station: string;
  train2_initial_delay_min: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  custom_hold_station: string;
  custom_hold_min: number;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
}

export interface SmartScheduleResponse {
  data_mode: string;
  priority_policy: PriorityPolicy;
  optimization_applied: boolean;
  status_message: string;
  score_original: number;
  score_optimized: number;
  conflicts_original_count: number;
  conflicts_optimized_count: number;
  conflicts_resolved_count: number;
  total_delay_original_min: number;
  total_delay_optimized_min: number;
  total_delay_saved_min: number;
  passenger_minutes_original: number;
  passenger_minutes_optimized: number;
  passenger_minutes_saved: number;
  fairness_original: number;
  fairness_optimized: number;
  train1_summary: TrainScheduleSummary;
  train2_summary: TrainScheduleSummary;
  station_comparison: ScheduleComparisonRow[];
  original_conflicts: ConflictRecord[];
  optimized_conflicts: ConflictRecord[];
  recommendations: SchedulingRecommendation[];
  limitations: string[];
  original_train1_journey: StationJourneyPoint[];
  optimized_train1_journey: StationJourneyPoint[];
  original_train2_journey: StationJourneyPoint[];
  optimized_train2_journey: StationJourneyPoint[];
  recommended_apply_params: ApplyScheduleParams;
}

export type MultiTrainType = "Superfast" | "Express" | "Intercity" | "Passenger" | "Special";

export interface MultiTrainRecord {
  id: string;
  number: string;
  name: string;
  type: MultiTrainType;
  route: string;
  corridor: string;
  origin_station: string;
  destination_station: string;
  priority: number;
  passengers: number;
  passenger_capacity: number;
  scheduled_departure: string;
  scheduled_arrival: string;
  predicted_arrival: string;
  dep_offset_min: number;
  start_delay_station: string;
  initial_delay_min: number;
  predicted_delay_min: number;
  available_recovery_buffer_min: number;
  estimated_passenger_impact: number;
  station_sequence: string[];
  status: string;
  is_simulated: boolean;
}

export interface MultiTrainCreateRequest {
  number: string;
  name: string;
  type: MultiTrainType;
  route?: string;
  priority: number;
  passengers: number;
  passenger_capacity?: number;
  dep_offset_min: number;
  start_delay_station: string;
  initial_delay_min: number;
}

export interface MultiTrainOptimizeRequest {
  train_ids: string[];
  priority_policy: PriorityPolicy;
  weather_category: WeatherCategory;
  rainfall_mm: number;
  fog_severity: number;
  recovery_buffer_multiplier: number;
  halt_duration_delta_min: number;
  time_of_travel: TimeOfTravel;
  day_of_week: DayOfWeekType;
  allow_departure_shift: boolean;
  max_departure_shift_min: number;
  allow_halt_optimization: boolean;
  allow_buffer_optimization: boolean;
  min_safe_headway_min: number;
}

export interface MultiTrainConflict {
  conflict_id: string;
  station_code: string;
  station_name: string;
  train_a_id: string;
  train_b_id: string;
  train_a: string;
  train_b: string;
  gap_min: number;
  conflict_type: "Platform Occupancy Overlap" | "Headway Separation Conflict";
  severity: "HIGH" | "MEDIUM";
  station_platforms: number;
}

export interface MultiTrainConflictResponse {
  data_mode: string;
  trains_evaluated: number;
  min_safe_headway_min: number;
  conflicts_count: number;
  high_severity_count: number;
  medium_severity_count: number;
  conflicts: MultiTrainConflict[];
  conflicts_by_station: Record<string, number>;
  conflicts_by_train: Record<string, number>;
}

export interface MultiTrainDecision {
  id: string;
  category: string;
  title: string;
  explanation: string;
  expected_impact: string;
}

export interface MultiTrainStationPoint {
  station_code: string;
  station_name: string;
  distance_km: number;
  scheduled_arrival: string;
  original_pred_arrival: string;
  optimized_pred_arrival: string;
  original_delay_min: number;
  optimized_delay_min: number;
  delay_saved_min: number;
  recovery_buffer_min: number;
  recovery_amount_min: number;
  halt_duration_min: number;
  status: string;
}

export interface MultiTrainResultRow {
  id: string;
  number: string;
  name: string;
  type: MultiTrainType;
  route: string;
  priority: number;
  passengers: number;
  passenger_capacity: number;
  scheduled_departure: string;
  revised_departure: string;
  scheduled_arrival: string;
  original_dest_eta: string;
  optimized_dest_eta: string;
  current_delay_min: number;
  original_dest_delay_min: number;
  optimized_dest_delay_min: number;
  delay_saved_min: number;
  departure_shift_min: number;
  original_absorbed_min: number;
  optimized_absorbed_min: number;
  available_recovery_buffer_min: number;
  recovery_stations_count: number;
  conflicts_original_count: number;
  conflicts_optimized_count: number;
  original_passenger_impact: number;
  optimized_passenger_impact: number;
  passenger_impact_saved: number;
  status_original: string;
  status_optimized: string;
  action_summary: string;
  decision_reasons: string[];
  station_journey: MultiTrainStationPoint[];
}

export interface MultiTrainOptimizeResponse {
  data_mode: string;
  corridor: string;
  priority_policy: PriorityPolicy;
  trains_evaluated: number;
  total_trains_optimized: number;
  optimization_applied: boolean;
  status_message: string;
  total_delay_original_min: number;
  total_delay_optimized_min: number;
  total_delay_saved_min: number;
  delay_reduction_pct: number;
  passenger_minutes_original: number;
  passenger_minutes_optimized: number;
  passenger_minutes_saved: number;
  conflicts_original_count: number;
  conflicts_optimized_count: number;
  conflicts_resolved_count: number;
  total_recovery_opportunities: number;
  total_delay_absorbed_min: number;
  applied_buffer_multiplier: number;
  applied_halt_delta_min: number;
  trains: MultiTrainResultRow[];
  original_conflicts: MultiTrainConflict[];
  optimized_conflicts: MultiTrainConflict[];
  decision_explanations: MultiTrainDecision[];
  limitations: string[];
  recommended_apply_params: ApplyScheduleParams;
}

export interface MultiTrainApplyResponse {
  status: string;
  data_mode: string;
  corridor: string;
  trains_synced: number;
  total_delay_saved_min: number;
  conflicts_resolved_count: number;
  recommended_apply_params: ApplyScheduleParams;
  schedule: MultiTrainOptimizeResponse;
}
