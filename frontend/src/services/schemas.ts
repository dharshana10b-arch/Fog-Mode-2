import { z } from "zod";

import {
  FOG_SEVERITIES,
  RECOVERY_STATUSES,
  RESERVATION_STATUSES,
  RISK_LEVELS,
} from "@/types/fogmode";

/**
 * The Fog Mode FastAPI contract, transcribed from the backend's `app/models.py` and its
 * generated openapi.json (Fog-Mode-2 API 0.1.0). Field names and optionality follow the
 * Pydantic models exactly. Responses are checked against these schemas at runtime, so a
 * backend change shows up as a clear error instead of a wrong number on screen.
 */

const dateTime = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: "is not a date-time",
});
const alertState = z.enum(RISK_LEVELS);
const fogSeverity = z.enum(FOG_SEVERITIES);
const etaTrend = z.enum(["RECOVERING", "WORSENING", "STABLE", "UNKNOWN"]);
const etaPattern = z.enum([
  "RECOVERING",
  "WORSENING",
  "LATE_ONSET_DELAY",
  "STABLE",
  "FLUCTUATING",
  "STALE_FEED",
  "MISSING_FEED",
]);
const simulated = z.boolean().default(true);

/* GET /health */
export const healthResponse = z.object({
  status: z.string(),
  service: z.string(),
  stage: z.number().int(),
  simulated_data: z.boolean(),
});

/* GET /simulation/scenarios */
const scenarioSummary = z.object({
  scenario_id: z.string(),
  title: z.string(),
  category: z.string(),
  description: z.string(),
  route_id: z.string(),
  incoming_train_id: z.string(),
  connecting_train_id: z.string(),
  pattern: etaPattern,
  simulated,
});
export const scenariosResponse = z.array(scenarioSummary);

/* POST /simulation/run */
const journeyContext = z.object({
  journey_id: z.string(),
  route_id: z.string(),
  incoming_train_id: z.string(),
  connecting_train_id: z.string(),
  scheduled_arrival: dateTime,
  connecting_departure: dateTime,
  min_transfer_minutes: z.number(),
  max_transfer_minutes: z.number(),
  safety_buffer_minutes: z.number(),
  passenger_action_minutes: z.number(),
  simulated,
});

const etaUpdate = z.object({
  observed_at: dateTime,
  eta: dateTime,
  source: z.string().default("simulated_feed"),
});

const fogObservation = z.object({
  observation_id: z.string().nullable().default(null),
  route_id: z.string(),
  observed_at: dateTime,
  severity: fogSeverity,
  section_id: z.string().nullable().default(null),
  visibility_meters: z.number().nullable().default(null),
  simulated,
});

const uncertaintyBreakdown = z.object({
  base_sigma_minutes: z.number(),
  horizon_sigma_minutes: z.number(),
  stale_sigma_minutes: z.number(),
  fog_sigma_minutes: z.number(),
  eta_sigma_minutes: z.number(),
  transfer_sigma_minutes: z.number(),
  total_sigma_minutes: z.number(),
});

const alertSessionState = z.object({
  last_state: alertState.nullable().default(null),
  last_notified_state: alertState.nullable().default(null),
  last_miss_probability: z.number().nullable().default(null),
  had_active_warning: z.boolean().default(false),
  last_evaluated_at: dateTime.nullable().default(null),
});

const alertEvaluation = z.object({
  journey_id: z.string(),
  evaluation_time: dateTime,
  state: alertState,
  raw_state: alertState,
  should_notify: z.boolean(),
  deduplicated: z.boolean(),
  early_warning_suppressed: z.boolean(),
  decision_deadline: dateTime,
  early_warning_start: dateTime,
  past_decision_deadline: z.boolean(),
  miss_probability: z.number().nullable().default(null),
  latest_eta: dateTime.nullable().default(null),
  last_update_at: dateTime.nullable().default(null),
  last_update_age_minutes: z.number().nullable().default(null),
  is_stale: z.boolean(),
  eta_trend: etaTrend,
  scheduled_margin_minutes: z.number().nullable().default(null),
  required_margin_minutes: z.number(),
  expected_slack_minutes: z.number().nullable().default(null),
  active_fog_severity: fogSeverity,
  fog_applied: z.boolean(),
  uncertainty: uncertaintyBreakdown.nullable().default(null),
  reasons: z.array(z.string()).default([]),
  summary: z.string(),
  next_session_state: alertSessionState,
  simulated,
});

const alertTransition = z.object({
  timestamp: dateTime,
  from_state: alertState.nullable().default(null),
  to_state: alertState,
  should_notify: z.boolean(),
  miss_probability: z.number().nullable().default(null),
  eta_trend: etaTrend,
  explanation: z.string(),
});

const groundTruth = z.object({
  actual_arrival: dateTime,
  actual_transfer_minutes: z.number(),
  connection_missed: z.boolean(),
  notes: z.string().default(""),
});

export const simulationRunResponse = z.object({
  scenario_id: z.string(),
  title: z.string(),
  category: z.string(),
  pattern: etaPattern,
  simulated,
  journey: journeyContext,
  decision_deadline: dateTime,
  eta_updates: z.array(etaUpdate),
  fog_observations: z.array(fogObservation),
  evaluations: z.array(alertEvaluation),
  alert_state_history: z.array(alertTransition),
  ground_truth: groundTruth,
});

/* POST /evaluation/run */
const approachOutcome = z.object({
  approach_name: z.string(),
  alert_issued: z.boolean(),
  first_alert_time: dateTime.nullable().default(null),
  lead_time_minutes: z.number().nullable().default(null),
  false_alert: z.boolean(),
  missed_alert: z.boolean(),
  actionable_alerts_fired: z.number().int(),
  duplicate_alerts: z.number().int(),
  recovery_recognized: z.boolean(),
  final_state: z.string().nullable().default(null),
});

const scenarioEvaluation = z.object({
  scenario_id: z.string(),
  title: z.string(),
  category: z.string(),
  connection_missed: z.boolean(),
  decision_deadline: dateTime,
  actual_arrival: dateTime,
  connecting_departure: dateTime,
  fog_mode: approachOutcome,
  baseline_a: approachOutcome,
  baseline_b: approachOutcome,
});

const approachMetrics = z.object({
  approach_name: z.string(),
  total_scenarios: z.number().int(),
  safe_connections: z.number().int(),
  missed_connections: z.number().int(),
  false_alerts: z.number().int(),
  false_alert_rate: z.number(),
  missed_connection_alerts: z.number().int(),
  missed_connection_alert_rate: z.number(),
  average_alert_lead_time_minutes: z.number(),
  alerted_scenarios_count: z.number().int(),
  duplicate_alert_count: z.number().int(),
  recovery_applicable_count: z.number().int(),
  recovery_recognized_count: z.number().int(),
  recovery_recognition_rate: z.number(),
});

export const evaluationRunResponse = z.object({
  total_scenarios: z.number().int(),
  simulated,
  fog_mode_metrics: approachMetrics,
  baseline_a_metrics: approachMetrics,
  baseline_b_metrics: approachMetrics,
  per_scenario_results: z.array(scenarioEvaluation),
  summary_comparison: z.object({
    metric_definitions: z.record(z.string(), z.string()),
    notes: z.array(z.string()),
  }),
});

/* POST /recovery/options */
const alternativeTrain = z.object({
  train_name: z.string(),
  train_number: z.string(),
  origin_station: z.string(),
  destination_station: z.string(),
  departure_time: dateTime,
  arrival_time: dateTime,
  journey_duration_minutes: z.number().int(),
  reservation_status: z.enum(RESERVATION_STATUSES),
  bookable: z.boolean(),
  availability_confirmed: z.boolean(),
  suitability_explanation: z.string(),
  simulated,
});

export const recoveryOptionsResponse = z.object({
  recovery_status: z.enum(RECOVERY_STATUSES),
  recovery_activated: z.boolean(),
  activation_reason: z.string(),
  current_station: z.string(),
  destination: z.string(),
  current_simulated_time: dateTime,
  original_connecting_train_number: z.string(),
  alternatives_count: z.number().int(),
  alternatives: z.array(alternativeTrain).default([]),
  unavailable_services: z.array(alternativeTrain).default([]),
  booking_disclaimer: z.string(),
  message: z.string(),
  simulated,
});

/* GET /stations */
export const stationSummary = z.object({
  code: z.string(),
  name: z.string(),
  lat: z.number().nullable().optional(),
  lon: z.number().nullable().optional(),
});
export const stationsResponse = z.array(stationSummary);

/* GET /trains/{number} */
export const trainStop = z.object({
  station_code: z.string(),
  station_name: z.string(),
  arrival: z.string().nullable(),
  departure: z.string().nullable(),
  arrival_minutes: z.number().nullable(),
  departure_minutes: z.number().nullable(),
  day_offset: z.number(),
});
export const trainLookupResponse = z.object({
  number: z.string(),
  name: z.string(),
  type: z.string(),
  stops: z.array(trainStop),
});

/* POST /recovery/network */
export const networkLeg = z.object({
  train_number: z.string(),
  train_name: z.string(),
  train_type: z.string().optional().default(""),
  from_station: z.string(),
  from_station_name: z.string().optional(),
  to_station: z.string(),
  to_station_name: z.string().optional(),
  departure: z.string(),
  arrival: z.string(),
  departure_day_offset: z.number().int().default(0),
  arrival_day_offset: z.number().int().default(0),
  duration_minutes: z.number(),
});

export const networkRecoveryOption = z.object({
  legs: z.array(networkLeg).min(1),
  stops_change: z.string().nullable(),
  stops_change_name: z.string().nullable().optional(),
  transfer_minutes: z.number(),
  total_duration_minutes: z.number(),
  elapsed_from_earliest_minutes: z.number().optional(),
  arrival: z.string(),
  arrival_day_offset: z.number().int().default(0),
  later_than_planned_minutes: z.number().nullable().optional(),
  reservation_status: z.enum(RESERVATION_STATUSES),
  note: z.string(),
});

export const networkRecoveryResponse = z.object({
  from_station: z.string(),
  to_station: z.string(),
  earliest_departure: z.string(),
  planned_arrival: z.string().nullable().optional(),
  count: z.number().int(),
  options: z.array(networkRecoveryOption),
  source: z.string().optional(),
});

/* Response types */
export type HealthResponse = z.infer<typeof healthResponse>;
export type ScenarioSummary = z.infer<typeof scenarioSummary>;
export type ScenariosResponse = z.infer<typeof scenariosResponse>;
export type AlertEvaluationResult = z.infer<typeof alertEvaluation>;
export type SimulationRunResponse = z.infer<typeof simulationRunResponse>;
export type ApproachMetrics = z.infer<typeof approachMetrics>;
export type ScenarioApproachOutcome = z.infer<typeof approachOutcome>;
export type StationSummary = z.infer<typeof stationSummary>;
export type StationsResponse = z.infer<typeof stationsResponse>;
export type TrainStop = z.infer<typeof trainStop>;
export type TrainLookupResponse = z.infer<typeof trainLookupResponse>;
export type NetworkLeg = z.infer<typeof networkLeg>;
export type NetworkRecoveryOption = z.infer<typeof networkRecoveryOption>;
export type NetworkRecoveryResponse = z.infer<typeof networkRecoveryResponse>;
export type EvaluationRunResponse = z.infer<typeof evaluationRunResponse>;
export type AlternativeTrainService = z.infer<typeof alternativeTrain>;
export type RecoveryOptionsResponse = z.infer<typeof recoveryOptionsResponse>;

/* Request types. An omitted optional field means "use the backend default". */
type AlertState = z.infer<typeof alertState>;
type FogSeverity = z.infer<typeof fogSeverity>;

/** Thresholds of the alert engine; every field is optional and defaults on the backend. */
export interface AlertEngineConfig {
  base_eta_uncertainty_minutes?: number;
  horizon_uncertainty_per_hour_minutes?: number;
  max_horizon_uncertainty_minutes?: number;
  stale_threshold_minutes?: number;
  stale_uncertain_threshold_minutes?: number;
  stale_uncertainty_per_minute?: number;
  max_stale_uncertainty_minutes?: number;
  fog_max_age_minutes?: number;
  fog_uncertainty_minutes?: Partial<Record<FogSeverity, number>>;
  trend_window_updates?: number;
  trend_stability_threshold_minutes?: number;
  watch_probability_threshold?: number;
  warning_probability_threshold?: number;
  critical_probability_threshold?: number;
  hysteresis_margin?: number;
  early_warning_window_minutes?: number;
  dedup_probability_delta?: number;
}

export interface SimulationRunRequest {
  scenario_id: string;
  /** Whole minutes, 1 to 120. */
  update_interval_minutes?: number;
  seed?: number;
  fog_severity_override?: FogSeverity;
  incoming_train_id?: string;
  connecting_train_id?: string;
  min_transfer_minutes?: number;
  max_transfer_minutes?: number;
  safety_buffer_minutes?: number;
  passenger_action_minutes?: number;
  config?: AlertEngineConfig;
}

export interface EvaluationRunRequest {
  scenario_ids?: string[];
  baseline_a_delay_threshold_minutes?: number;
  config?: AlertEngineConfig;
}

export interface RecoveryOptionsRequest {
  current_station: string;
  destination: string;
  /** Timezone-aware ISO date-time. */
  current_simulated_time: string;
  original_connecting_train_number: string;
  original_connecting_departure?: string;
  estimated_arrival?: string;
  min_transfer_minutes?: number;
  alert_state?: AlertState;
  miss_probability?: number;
}

export interface NetworkRecoveryRequest {
  from_station: string;
  to_station: string;
  earliest_departure: string;
  planned_arrival?: string | null;
  max_results?: number;
}
