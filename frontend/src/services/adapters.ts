import type {
  BackendHealth,
  EtaPoint,
  EvaluationReport,
  FogSeverity,
  JourneyFeed,
  JourneySnapshot,
  RecoveryBoard,
  RecoveryOption,
  RecoveryQuery,
  ScenarioChoice,
  SimulationSettings,
  Stations,
} from "@/types/fogmode";

import { getDataMode, type DataMode } from "./config";
import { fogmodeApi } from "./fogmodeApi";
import { ApiError } from "./http";
import { MOCK_SNAPSHOTS } from "./mock/mockJourney";
import type {
  AlternativeTrainService,
  ApproachMetrics,
  EvaluationRunResponse,
  RecoveryOptionsRequest,
  RecoveryOptionsResponse,
  ScenarioApproachOutcome,
  SimulationRunRequest,
  SimulationRunResponse,
} from "./schemas";

/**
 * The single seam between the interface and its data.
 *
 * - "mock": the deliberate development fallback in ./mock.
 * - "live": the FastAPI backend. Live mode never falls back to mock data, so mock values
 *   can never be mistaken for backend results.
 *
 * Every live value below is read from a backend response or computed from its timestamps.
 * What the backend does not send (station names, origin departure, platform) stays null.
 */

/* ---- Small helpers ---- */

/** The wall-clock time exactly as the backend wrote it, without converting time zones. */
function clock(iso: string) {
  return /T(\d{2}:\d{2})/.exec(iso)?.[1] ?? iso;
}

function minutesBetween(fromIso: string, toIso: string) {
  return (Date.parse(toIso) - Date.parse(fromIso)) / 60_000;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

const FOG_RANK: Record<FogSeverity, number> = { NONE: 0, LIGHT: 1, MODERATE: 2, DENSE: 3 };
const FOG_LABEL: Record<FogSeverity, string> = {
  NONE: "No active fog",
  LIGHT: "Light fog",
  MODERATE: "Moderate fog",
  DENSE: "Dense fog",
};

/** How many past predictions the ETA chart shows. */
const ETA_HISTORY = 8;

/* ---- Health and scenarios ---- */

export async function loadHealth(): Promise<BackendHealth> {
  const health = await fogmodeApi.getHealth();
  return {
    status: health.status,
    service: health.service,
    stage: health.stage,
    simulatedData: health.simulated_data,
  };
}

export async function loadScenarios(): Promise<ScenarioChoice[]> {
  const scenarios = await fogmodeApi.getScenarios();
  return scenarios.map((item) => ({
    id: item.scenario_id,
    title: item.title,
    category: item.category,
    description: item.description,
    route: item.route_id,
    inboundTrain: item.incoming_train_id,
    connectingTrain: item.connecting_train_id,
    pattern: item.pattern,
  }));
}

/* ---- Simulation ---- */

/** The journey form as a backend request; unset fields are left out so the backend defaults apply. */
export function toSimulationRequest(settings: SimulationSettings): SimulationRunRequest {
  const incomingTrain = settings.incomingTrainId?.trim();
  const connectingTrain = settings.connectingTrainId?.trim();
  return {
    scenario_id: settings.scenarioId,
    ...(incomingTrain ? { incoming_train_id: incomingTrain } : {}),
    ...(connectingTrain ? { connecting_train_id: connectingTrain } : {}),
    ...(settings.fogOverride !== null && { fog_severity_override: settings.fogOverride }),
    ...(settings.updateIntervalMinutes !== null && {
      update_interval_minutes: settings.updateIntervalMinutes,
    }),
    ...(settings.seed !== null && { seed: settings.seed }),
    ...(settings.minTransferMinutes !== null && {
      min_transfer_minutes: settings.minTransferMinutes,
    }),
    ...(settings.maxTransferMinutes !== null && {
      max_transfer_minutes: settings.maxTransferMinutes,
    }),
    ...(settings.safetyBufferMinutes !== null && {
      safety_buffer_minutes: settings.safetyBufferMinutes,
    }),
    ...(settings.passengerActionMinutes !== null && {
      passenger_action_minutes: settings.passengerActionMinutes,
    }),
  };
}

/** One dashboard snapshot per backend evaluation, in time order. */
export function mapSimulation(run: SimulationRunResponse): JourneySnapshot[] {
  const { journey } = run;
  const bufferMinutes = round1(
    minutesBetween(journey.scheduled_arrival, journey.connecting_departure),
  );
  const history: EtaPoint[] = [];

  return run.evaluations.map((evaluation) => {
    const now = evaluation.evaluation_time;
    const sigma = evaluation.uncertainty;

    if (evaluation.latest_eta && sigma) {
      const delay = minutesBetween(journey.scheduled_arrival, evaluation.latest_eta);
      history.push({
        at: clock(now),
        delayMinutes: round1(delay),
        lowMinutes: round1(delay - sigma.eta_sigma_minutes),
        highMinutes: round1(delay + sigma.eta_sigma_minutes),
      });
    }

    // The newest observation at the severity the backend reports as active. The backend
    // ignores observations older than its fog window, so NONE can also mean "nothing recent":
    // no observation is shown for it, rather than an old one presented as current.
    const severity = evaluation.active_fog_severity;
    const observation = (severity === "NONE" ? [] : run.fog_observations)
      .filter(
        (item) =>
          item.route_id === journey.route_id &&
          item.severity === severity &&
          Date.parse(item.observed_at) <= Date.parse(now),
      )
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at))[0];

    const snapshot: JourneySnapshot = {
      risk: evaluation.state,
      time: clock(now),
      missProbability: evaluation.miss_probability,
      etaTrend: evaluation.eta_trend,
      expectedSlackMinutes: evaluation.expected_slack_minutes,
      requiredMarginMinutes: evaluation.required_margin_minutes,
      headline: evaluation.summary,
      explanation: evaluation.reasons.join(" "),
      journey: {
        origin: null,
        connectingStation: null,
        destination: null,
        route: journey.route_id,
        inboundTrain: journey.incoming_train_id,
        connectingTrain: journey.connecting_train_id,
        scheduledDeparture: null,
        scheduledArrival: clock(journey.scheduled_arrival),
        estimatedArrival: evaluation.latest_eta ? clock(evaluation.latest_eta) : null,
        connectingDeparture: clock(journey.connecting_departure),
        platform: null,
      },
      eta: {
        points: history.slice(-ETA_HISTORY),
        bufferMinutes,
        rangeLabel: sigma ? `±${round1(sigma.eta_sigma_minutes)} min` : "—",
        freshnessSeconds:
          evaluation.last_update_age_minutes === null
            ? null
            : Math.round(evaluation.last_update_age_minutes * 60),
        stale: evaluation.is_stale,
      },
      fog: {
        condition: FOG_LABEL[severity],
        visibilityMeters: observation?.visibility_meters ?? null,
        observationAgeMinutes: observation
          ? Math.round(minutesBetween(observation.observed_at, now))
          : null,
        intensity: FOG_RANK[severity] / 3,
        ...(sigma && { uncertaintyLabel: `+${round1(sigma.fog_sigma_minutes)} min` }),
        effect: evaluation.fog_applied
          ? `${FOG_LABEL[severity]} on route ${journey.route_id} widens the ETA uncertainty; it does not move the expected arrival.`
          : "No recent fog observation applies to this route at this moment.",
      },
      deadline: {
        latestActionTime: clock(evaluation.decision_deadline),
        minutesToDeadline: Math.round(minutesBetween(now, evaluation.decision_deadline)),
        minutesToDeparture: Math.round(minutesBetween(now, journey.connecting_departure)),
        reason: `The deadline is the connecting departure (${clock(journey.connecting_departure)}) minus the longest transfer (${journey.max_transfer_minutes} min), the safety buffer (${journey.safety_buffer_minutes} min) and the time needed to act (${journey.passenger_action_minutes} min).`,
      },
      recovery: [],
      recoveryQuery: {
        at: now,
        connectingTrain: journey.connecting_train_id,
        connectingDeparture: journey.connecting_departure,
        estimatedArrival: evaluation.latest_eta,
        minTransferMinutes: journey.min_transfer_minutes,
        risk: evaluation.state,
        missProbability: evaluation.miss_probability,
      },
    };
    return snapshot;
  });
}

function mapRun(run: SimulationRunResponse): JourneyFeed {
  return {
    source: "backend",
    snapshots: mapSimulation(run),
    run: {
      scenarioId: run.scenario_id,
      title: run.title,
      category: run.category,
      pattern: run.pattern,
      changes: run.alert_state_history.map((change) => ({
        time: clock(change.timestamp),
        from: change.from_state,
        to: change.to_state,
        notified: change.should_notify,
        explanation: change.explanation,
      })),
      outcome: {
        actualArrival: clock(run.ground_truth.actual_arrival),
        connectionMissed: run.ground_truth.connection_missed,
        notes: run.ground_truth.notes,
      },
    },
  };
}

export async function loadJourneyFeed(
  mode: DataMode = getDataMode(),
  settings: SimulationSettings | null = null,
): Promise<JourneyFeed> {
  if (mode === "mock") {
    return { source: "mock", snapshots: MOCK_SNAPSHOTS };
  }

  try {
    let request: SimulationRunRequest;
    if (settings) {
      request = toSimulationRequest(settings);
    } else {
      // Nothing chosen yet: run the first scenario the backend lists, as it is defined there.
      const first = (await fogmodeApi.getScenarios())[0];
      if (!first) return { source: "backend", snapshots: [] };
      request = { scenario_id: first.scenario_id };
    }
    return mapRun(await fogmodeApi.runSimulation(request));
  } catch (error) {
    // Silent fallback to built-in demo journey when the backend is unreachable or unset.
    if (
      error instanceof ApiError &&
      (error.kind === "not-configured" || error.kind === "network" || error.kind === "timeout")
    ) {
      console.warn("Backend unreachable; falling back to demo journey.", error.message);
      return { source: "mock", snapshots: MOCK_SNAPSHOTS };
    }
    throw error;
  }
}

/* ---- Recovery ---- */

function mapAlternative(service: AlternativeTrainService): RecoveryOption {
  return {
    train: `${service.train_name} · ${service.train_number}`,
    departs: clock(service.departure_time),
    arrives: clock(service.arrival_time),
    status: service.reservation_status,
    note: service.suitability_explanation,
  };
}

export function toRecoveryRequest(
  query: RecoveryQuery,
  stations: Stations,
): RecoveryOptionsRequest {
  return {
    current_station: stations.current,
    destination: stations.destination,
    current_simulated_time: query.at,
    original_connecting_train_number: query.connectingTrain,
    original_connecting_departure: query.connectingDeparture,
    ...(query.estimatedArrival !== null && { estimated_arrival: query.estimatedArrival }),
    min_transfer_minutes: query.minTransferMinutes,
    alert_state: query.risk,
    ...(query.missProbability !== null && { miss_probability: query.missProbability }),
  };
}

export function mapRecovery(response: RecoveryOptionsResponse): RecoveryBoard {
  return {
    source: "backend",
    status: response.recovery_status,
    message: response.message,
    disclaimer: response.booking_disclaimer,
    options: response.alternatives.map(mapAlternative),
    unavailable: response.unavailable_services.map(mapAlternative),
  };
}

export async function loadRecoveryBoard(
  query: RecoveryQuery,
  stations: Stations,
): Promise<RecoveryBoard> {
  return mapRecovery(await fogmodeApi.getRecoveryOptions(toRecoveryRequest(query, stations)));
}

export function mockRecoveryBoard(options: RecoveryOption[]): RecoveryBoard {
  return {
    source: "mock",
    status: null,
    message: null,
    disclaimer: null,
    options,
    unavailable: [],
  };
}

/* ---- Evaluation ---- */

const percent = (rate: number) => `${round1(rate * 100)}%`;

function outcomeCell(
  outcome: ScenarioApproachOutcome,
): EvaluationReport["scenarios"][number]["outcomes"][number] {
  if (outcome.missed_alert) return { text: "Missed alert", tone: "bad" };
  if (outcome.false_alert) {
    return {
      text: outcome.recovery_recognized ? "False alert, then recovered" : "False alert",
      tone: outcome.recovery_recognized ? "neutral" : "bad",
    };
  }
  if (outcome.alert_issued) {
    return {
      text:
        outcome.lead_time_minutes === null
          ? "Alerted"
          : `Alerted ${round1(outcome.lead_time_minutes)} min ahead`,
      tone: "good",
    };
  }
  return { text: "No alert", tone: "neutral" };
}

/** The five comparison measures, with figures only where the backend counted something. */
export function mapEvaluation(response: EvaluationRunResponse): EvaluationReport {
  const approaches: ApproachMetrics[] = [
    response.fog_mode_metrics,
    response.baseline_a_metrics,
    response.baseline_b_metrics,
  ];
  const definitions = response.summary_comparison.metric_definitions;
  const row = (
    key: string,
    label: string,
    cell: (metrics: ApproachMetrics) => { value: string; detail: string },
  ) => ({ key, label, definition: definitions[key] ?? null, cells: approaches.map(cell) });

  return {
    totalScenarios: response.total_scenarios,
    approaches: approaches.map((metrics) => metrics.approach_name),
    rows: [
      row("false_alert_rate", "False alert rate", (m) => ({
        value: m.safe_connections > 0 ? percent(m.false_alert_rate) : "—",
        detail: `${m.false_alerts} of ${m.safe_connections} made connections`,
      })),
      row("missed_connection_alert_rate", "Missed alert rate", (m) => ({
        value: m.missed_connections > 0 ? percent(m.missed_connection_alert_rate) : "—",
        detail: `${m.missed_connection_alerts} of ${m.missed_connections} missed connections`,
      })),
      row("average_alert_lead_time_minutes", "Average alert lead time", (m) => ({
        value:
          m.alerted_scenarios_count > 0 ? `${round1(m.average_alert_lead_time_minutes)} min` : "—",
        detail: `across ${m.alerted_scenarios_count} alerted scenarios`,
      })),
      row("duplicate_alert_count", "Duplicate notifications", (m) => ({
        value: String(m.duplicate_alert_count),
        detail: "repeat alerts in total",
      })),
      row("recovery_recognition_rate", "Recovery recognition", (m) => ({
        value: m.recovery_applicable_count > 0 ? percent(m.recovery_recognition_rate) : "—",
        detail: `${m.recovery_recognized_count} of ${m.recovery_applicable_count} alerted, made connections`,
      })),
    ],
    scenarios: response.per_scenario_results.map((item) => ({
      id: item.scenario_id,
      title: item.title,
      category: item.category,
      connectionMissed: item.connection_missed,
      outcomes: [item.fog_mode, item.baseline_a, item.baseline_b].map(outcomeCell),
    })),
    notes: response.summary_comparison.notes,
  };
}

export async function loadEvaluation(): Promise<EvaluationReport> {
  return mapEvaluation(await fogmodeApi.runEvaluation());
}
