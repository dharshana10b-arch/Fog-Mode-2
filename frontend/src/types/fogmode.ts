/**
 * View models for the Fog Mode interface.
 *
 * These describe what the screens need to draw. They are NOT the FastAPI response schemas
 * (those live in src/services/schemas.ts). Backend responses are mapped into these shapes
 * in src/services/adapters.ts. A field the backend does not provide is null, never made up.
 */

export const RISK_LEVELS = [
  "SAFE",
  "WATCH",
  "WARNING",
  "CRITICAL",
  "UNCERTAIN",
  "RECOVERED",
] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const RESERVATION_STATUSES = [
  "CONFIRMED",
  "RAC",
  "WAITLISTED",
  "UNAVAILABLE",
  "UNKNOWN",
] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export interface EtaPoint {
  /** Clock time the prediction was made, "HH:MM". */
  at: string;
  /** Predicted delay at the connecting station, in minutes. */
  delayMinutes: number;
  /** Lower and upper edge of the uncertainty range, in minutes of delay. */
  lowMinutes: number;
  highMinutes: number;
}

export interface RecoveryOption {
  train: string;
  departs: string;
  arrives: string;
  status: ReservationStatus;
  note: string;
}

export interface JourneySnapshot {
  risk: RiskLevel;
  /** Simulated clock time of this evaluation (live backend only). */
  time?: string;
  /** What a recovery search for this moment needs (live backend only). */
  recoveryQuery?: RecoveryQuery;
  /** Heuristic miss probability from the backend alert engine (0..1, not calibrated ML). */
  missProbability?: number | null;
  /** ETA trend reported by the backend alert engine. */
  etaTrend?: string;
  /** Expected slack vs required margin in minutes (live backend only). */
  expectedSlackMinutes?: number | null;
  requiredMarginMinutes?: number;
  headline: string;
  explanation: string;
  journey: {
    /** Stations, origin departure and platform are not in the backend's simulation answer. */
    origin: string | null;
    connectingStation: string | null;
    destination: string | null;
    /** The backend's route id, when stations are not named. */
    route?: string;
    inboundTrain: string;
    connectingTrain: string;
    scheduledDeparture: string | null;
    scheduledArrival: string;
    /** Null while the backend has no ETA update to go on. */
    estimatedArrival: string | null;
    connectingDeparture: string;
    /** Optional scheduled arrival of the connecting train at the final destination ("HH:MM"). */
    connectingArrival?: string | null;
    /** Optional bare train number of the connecting train (e.g. "12621"). */
    connectingTrainNumber?: string | null;
    platform: string | null;
  };
  eta: {
    points: EtaPoint[];
    /** Minutes between scheduled arrival and the connecting departure. */
    bufferMinutes: number;
    rangeLabel: string;
    /** Null when no update has arrived yet. */
    freshnessSeconds: number | null;
    /** The backend's own staleness verdict; without it, older than 5 minutes counts as stale. */
    stale?: boolean;
  };
  fog: {
    condition: string;
    visibilityMeters: number | null;
    observationAgeMinutes: number | null;
    /** 0 (clear) to 1 (dense). */
    intensity: number;
    /** Minutes of uncertainty the fog adds, as reported by the backend. */
    uncertaintyLabel?: string;
    effect: string;
  };
  deadline: {
    latestActionTime: string;
    minutesToDeadline: number;
    minutesToDeparture: number;
    reason: string;
  };
  recovery: RecoveryOption[];
}

export type DataSource = "mock" | "backend";

export interface JourneyFeed {
  source: DataSource;
  snapshots: JourneySnapshot[];
  /** Present only for a backend simulation run. */
  run?: SimulationRunInfo;
}

/* ---- Live backend view models (filled by src/services/adapters.ts) ---- */

export const FOG_SEVERITIES = ["NONE", "LIGHT", "MODERATE", "DENSE"] as const;
export type FogSeverity = (typeof FOG_SEVERITIES)[number];

export const RECOVERY_STATUSES = ["ACTIVATED", "NOT_NEEDED", "NO_ALTERNATIVES"] as const;
export type RecoveryStatus = (typeof RECOVERY_STATUSES)[number];

/** What a recovery search needs from one moment of a simulated journey. */
export interface RecoveryQuery {
  /** ISO timestamps exactly as the backend sent them. */
  at: string;
  connectingTrain: string;
  connectingDeparture: string;
  estimatedArrival: string | null;
  minTransferMinutes: number;
  risk: RiskLevel;
  missProbability: number | null;
}

/** Station codes for a recovery search. The simulation answer does not contain them. */
export interface Stations {
  current: string;
  destination: string;
}

export interface RecoveryBoard {
  source: DataSource;
  /** Null for mock data, which has no recovery engine behind it. */
  status: RecoveryStatus | null;
  message: string | null;
  disclaimer: string | null;
  options: RecoveryOption[];
  unavailable: RecoveryOption[];
}

export interface AlertChange {
  time: string;
  from: RiskLevel | null;
  to: RiskLevel;
  notified: boolean;
  explanation: string;
}

/** The scenario behind a live feed: its alert history and scored outcome. */
export interface SimulationRunInfo {
  scenarioId: string;
  title: string;
  category: string;
  pattern: string;
  changes: AlertChange[];
  outcome: { actualArrival: string; connectionMissed: boolean; notes: string };
}

export interface ScenarioChoice {
  id: string;
  title: string;
  category: string;
  description: string;
  route: string;
  inboundTrain: string;
  connectingTrain: string;
  pattern: string;
}

/** The journey configuration form. Null means "use the scenario's own value". */
export interface SimulationSettings {
  scenarioId: string;
  incomingTrainId?: string | null;
  connectingTrainId?: string | null;
  fogOverride: FogSeverity | null;
  updateIntervalMinutes: number | null;
  seed: number | null;
  minTransferMinutes: number | null;
  maxTransferMinutes: number | null;
  safetyBufferMinutes: number | null;
  passengerActionMinutes: number | null;
}

/** Passenger-entered corridor context kept locally alongside a simulation run. */
export interface PassengerJourneyMeta {
  label: string;
  origin: string;
  interchange: string;
  destination: string;
  firstTrainDeparture?: string;
}

/** Summary saved in local browser storage for the MVP journey history list. */
export interface SavedJourneySummary {
  risk: RiskLevel;
  connectionMissed: boolean;
  actualArrival: string;
  scheduledArrival: string;
  connectingDeparture: string;
  incomingTrain: string;
  connectingTrain: string;
  headline: string;
  simulatedTime: string;
}

export interface SavedCustomJourney {
  firstTrainNumber: string;
  firstTrainName: string;
  connectingTrainNumber: string;
  connectingTrainName: string;
  scheduledArrival: string;
  connectingDeparture: string;
  connectingArrival?: string | null;
  minTransferMinutes: number;
  expectedDelayMinutes?: number | null;
}

export interface SavedJourney {
  id: string;
  label: string;
  createdAt: string;
  origin: string;
  interchange: string;
  destination: string;
  firstTrainDeparture?: string;
  settings?: SimulationSettings;
  custom?: SavedCustomJourney;
  lastSummary?: SavedJourneySummary;
}

export interface BackendHealth {
  status: string;
  service: string;
  stage: number;
  simulatedData: boolean;
}

export interface EvaluationMetricRow {
  key: string;
  label: string;
  /** The backend's own definition of the metric, when it sends one. */
  definition: string | null;
  /** One cell per approach, in the order of EvaluationReport.approaches. */
  cells: { value: string; detail: string }[];
}

export interface EvaluationScenarioRow {
  id: string;
  title: string;
  category: string;
  connectionMissed: boolean;
  /** One short outcome per approach, in the order of EvaluationReport.approaches. */
  outcomes: { text: string; tone: "good" | "bad" | "neutral" }[];
}

export interface EvaluationReport {
  totalScenarios: number;
  approaches: string[];
  rows: EvaluationMetricRow[];
  scenarios: EvaluationScenarioRow[];
  notes: string[];
}
