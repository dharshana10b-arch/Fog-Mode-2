export type AlertState =
  | "SAFE"
  | "WATCH"
  | "WARNING"
  | "CRITICAL"
  | "UNCERTAIN"
  | "RECOVERED";

export type ETATrend = "RECOVERING" | "WORSENING" | "STABLE" | "UNKNOWN";

export type FogSeverity = "NONE" | "LIGHT" | "MODERATE" | "DENSE";

export type ETAPattern =
  | "RECOVERING"
  | "WORSENING"
  | "LATE_ONSET_DELAY"
  | "STABLE"
  | "FLUCTUATING"
  | "STALE_FEED"
  | "MISSING_FEED";

export type ReservationStatus =
  | "CONFIRMED"
  | "RAC"
  | "WAITLISTED"
  | "UNAVAILABLE"
  | "UNKNOWN";

export type RecoveryStatus = "ACTIVATED" | "NOT_NEEDED" | "NO_ALTERNATIVES";

export type AppSectionId =
  | "dashboard"
  | "journey"
  | "monitoring"
  | "alerts"
  | "recovery"
  | "evaluation";

export interface HealthStatus {
  status: string;
  service: string;
  stage: number;
  simulated_data: boolean;
}

export interface ETAUpdate {
  observed_at: string;
  eta: string;
  source: string;
}

export interface FogObservation {
  observation_id?: string | null;
  route_id: string;
  observed_at: string;
  severity: FogSeverity;
  section_id?: string | null;
  visibility_meters?: number | null;
  simulated: boolean;
}

export interface JourneyContext {
  journey_id: string;
  route_id: string;
  incoming_train_id: string;
  connecting_train_id: string;
  scheduled_arrival: string;
  connecting_departure: string;
  min_transfer_minutes: number;
  max_transfer_minutes: number;
  safety_buffer_minutes: number;
  passenger_action_minutes: number;
  simulated: boolean;
}

export interface UncertaintyBreakdown {
  base_sigma_minutes: number;
  horizon_sigma_minutes: number;
  stale_sigma_minutes: number;
  fog_sigma_minutes: number;
  eta_sigma_minutes: number;
  transfer_sigma_minutes: number;
  total_sigma_minutes: number;
}

export interface AlertSessionState {
  last_state: AlertState | null;
  last_notified_state: AlertState | null;
  last_miss_probability: number | null;
  had_active_warning: boolean;
  last_evaluated_at: string | null;
}

export interface AlertEvaluationResult {
  journey_id: string;
  evaluation_time: string;
  state: AlertState;
  raw_state: AlertState;
  should_notify: boolean;
  deduplicated: boolean;
  early_warning_suppressed: boolean;
  decision_deadline: string;
  early_warning_start: string;
  past_decision_deadline: boolean;
  miss_probability: number | null;
  latest_eta: string | null;
  last_update_at: string | null;
  last_update_age_minutes: number | null;
  is_stale: boolean;
  eta_trend: ETATrend;
  scheduled_margin_minutes: number | null;
  required_margin_minutes: number;
  expected_slack_minutes: number | null;
  active_fog_severity: FogSeverity;
  fog_applied: boolean;
  uncertainty: UncertaintyBreakdown | null;
  reasons: string[];
  summary: string;
  next_session_state: AlertSessionState;
  simulated: boolean;
}

export interface AlertTransition {
  timestamp: string;
  from_state: AlertState | null;
  to_state: AlertState;
  should_notify: boolean;
  miss_probability: number | null;
  eta_trend: ETATrend;
  explanation: string;
}

export interface ScenarioGroundTruth {
  actual_arrival: string;
  actual_transfer_minutes: number;
  connection_missed: boolean;
  notes: string;
}

export interface ScenarioSummary {
  scenario_id: string;
  title: string;
  category: string;
  description: string;
  route_id: string;
  incoming_train_id: string;
  connecting_train_id: string;
  pattern: ETAPattern;
  simulated: boolean;
}

export interface SimulationRunRequest {
  scenario_id: string;
  update_interval_minutes?: number;
  seed?: number;
  fog_severity_override?: FogSeverity | null;
  incoming_train_id?: string;
  connecting_train_id?: string;
  min_transfer_minutes?: number;
  max_transfer_minutes?: number;
  safety_buffer_minutes?: number;
  passenger_action_minutes?: number;
}

export interface SimulationRunResponse {
  scenario_id: string;
  title: string;
  category: string;
  pattern: ETAPattern;
  simulated: boolean;
  journey: JourneyContext;
  decision_deadline: string;
  eta_updates: ETAUpdate[];
  fog_observations: FogObservation[];
  evaluations: AlertEvaluationResult[];
  alert_state_history: AlertTransition[];
  ground_truth: ScenarioGroundTruth;
}

export interface ScenarioApproachOutcome {
  approach_name: string;
  alert_issued: boolean;
  first_alert_time: string | null;
  lead_time_minutes: number | null;
  false_alert: boolean;
  missed_alert: boolean;
  actionable_alerts_fired: number;
  duplicate_alerts: number;
  recovery_recognized: boolean;
  final_state: string | null;
}

export interface ScenarioEvaluationResult {
  scenario_id: string;
  title: string;
  category: string;
  connection_missed: boolean;
  decision_deadline: string;
  actual_arrival: string;
  connecting_departure: string;
  fog_mode: ScenarioApproachOutcome;
  baseline_a: ScenarioApproachOutcome;
  baseline_b: ScenarioApproachOutcome;
}

export interface ApproachMetrics {
  approach_name: string;
  total_scenarios: number;
  safe_connections: number;
  missed_connections: number;
  false_alerts: number;
  false_alert_rate: number;
  missed_connection_alerts: number;
  missed_connection_alert_rate: number;
  average_alert_lead_time_minutes: number;
  alerted_scenarios_count: number;
  duplicate_alert_count: number;
  recovery_applicable_count: number;
  recovery_recognized_count: number;
  recovery_recognition_rate: number;
}

export interface EvaluationRunRequest {
  scenario_ids?: string[] | null;
  baseline_a_delay_threshold_minutes?: number;
}

export interface EvaluationSummaryComparison {
  metric_definitions: Record<string, string>;
  notes: string[];
}

export interface EvaluationRunResponse {
  total_scenarios: number;
  simulated: boolean;
  fog_mode_metrics: ApproachMetrics;
  baseline_a_metrics: ApproachMetrics;
  baseline_b_metrics: ApproachMetrics;
  per_scenario_results: ScenarioEvaluationResult[];
  summary_comparison: EvaluationSummaryComparison;
}

export interface AlternativeTrainService {
  train_name: string;
  train_number: string;
  origin_station: string;
  destination_station: string;
  departure_time: string;
  arrival_time: string;
  journey_duration_minutes: number;
  reservation_status: ReservationStatus;
  bookable: boolean;
  availability_confirmed: boolean;
  suitability_explanation: string;
  simulated: boolean;
}

export interface RecoveryOptionsRequest {
  current_station: string;
  destination: string;
  current_simulated_time: string;
  original_connecting_train_number: string;
  original_connecting_departure?: string | null;
  estimated_arrival?: string | null;
  min_transfer_minutes?: number;
  alert_state?: AlertState | null;
  miss_probability?: number | null;
}

export interface RecoveryOptionsResponse {
  recovery_status: RecoveryStatus;
  recovery_activated: boolean;
  activation_reason: string;
  current_station: string;
  destination: string;
  current_simulated_time: string;
  original_connecting_train_number: string;
  alternatives_count: number;
  alternatives: AlternativeTrainService[];
  unavailable_services: AlternativeTrainService[];
  booking_disclaimer: string;
  message: string;
  simulated: boolean;
}

export interface JourneyConfig {
  scenarioId: string;
  startingStation: string;
  interchangeStation: string;
  destination: string;
  incomingTrainId: string;
  connectingTrainId: string;
  minTransferMinutes: number;
  maxTransferMinutes: number;
  safetyBufferMinutes: number;
  passengerActionMinutes: number;
  updateIntervalMinutes: number;
  seed: number;
  fogSeverityOverride: FogSeverity | "SCENARIO_DEFAULT";
}
