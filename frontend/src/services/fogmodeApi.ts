import type { z } from "zod";

import { ApiError, request } from "./http";
import {
  evaluationRunResponse,
  healthResponse,
  networkRecoveryResponse,
  recoveryOptionsResponse,
  scenariosResponse,
  simulationRunResponse,
  stationsResponse,
  trainLookupResponse,
  type EvaluationRunRequest,
  type EvaluationRunResponse,
  type HealthResponse,
  type NetworkRecoveryRequest,
  type NetworkRecoveryResponse,
  type RecoveryOptionsRequest,
  type RecoveryOptionsResponse,
  type ScenariosResponse,
  type SimulationRunRequest,
  type SimulationRunResponse,
  type StationsResponse,
  type TrainLookupResponse,
} from "./schemas";

/**
 * The Fog Mode FastAPI endpoints. This file is the only place that names them. Request and
 * response shapes come from ./schemas.ts; map responses to view models in ./adapters.ts.
 */
export const ENDPOINTS = [
  { id: "health", method: "GET", path: "/health", label: "Health check", sampleBody: "" },
  {
    id: "scenarios",
    method: "GET",
    path: "/simulation/scenarios",
    label: "Simulation scenarios",
    sampleBody: "",
  },
  {
    id: "simulation",
    method: "POST",
    path: "/simulation/run",
    label: "Run simulation",
    sampleBody: '{\n  "scenario_id": ""\n}',
  },
  {
    id: "evaluation",
    method: "POST",
    path: "/evaluation/run",
    label: "Run evaluation",
    sampleBody: "{}",
  },
  {
    id: "recovery",
    method: "POST",
    path: "/recovery/options",
    label: "Recovery options",
    sampleBody:
      '{\n  "current_station": "",\n  "destination": "",\n  "current_simulated_time": "",\n  "original_connecting_train_number": ""\n}',
  },
] as const;

export type Endpoint = (typeof ENDPOINTS)[number];
export type EndpointId = Endpoint["id"];

/** The evaluation runs every scenario three times, so it gets longer to answer. */
const EVALUATION_TIMEOUT_MS = 60_000;

/** Checks a backend answer against its schema; a mismatch is an error, never a guess. */
function validate<T>(schema: z.ZodType<T>, data: unknown, what: string): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const where = issue?.path.join(".") || "answer";
  throw new ApiError(
    `The backend's ${what} does not match the expected format (${where}: ${issue?.message ?? "invalid"}).`,
    "invalid",
  );
}

export const fogmodeApi = {
  getHealth: async (): Promise<HealthResponse> =>
    validate(healthResponse, await request("/health", { method: "GET" }), "health answer"),
  getScenarios: async (): Promise<ScenariosResponse> =>
    validate(
      scenariosResponse,
      await request("/simulation/scenarios", { method: "GET" }),
      "scenario list",
    ),
  runSimulation: async (body: SimulationRunRequest): Promise<SimulationRunResponse> =>
    validate(
      simulationRunResponse,
      await request("/simulation/run", { method: "POST", body }),
      "simulation result",
    ),
  runEvaluation: async (body: EvaluationRunRequest = {}): Promise<EvaluationRunResponse> =>
    validate(
      evaluationRunResponse,
      await request("/evaluation/run", {
        method: "POST",
        body,
        timeoutMs: EVALUATION_TIMEOUT_MS,
      }),
      "evaluation result",
    ),
  getRecoveryOptions: async (body: RecoveryOptionsRequest): Promise<RecoveryOptionsResponse> =>
    validate(
      recoveryOptionsResponse,
      await request("/recovery/options", { method: "POST", body }),
      "recovery answer",
    ),
  searchStations: async (q: string, limit = 10): Promise<StationsResponse> => {
    const params = new URLSearchParams({ q, limit: String(limit) });
    return validate(
      stationsResponse,
      await request(`/stations?${params.toString()}`, { method: "GET" }),
      "station list",
    );
  },
  getTrain: async (number: string): Promise<TrainLookupResponse> =>
    validate(
      trainLookupResponse,
      await request(`/trains/${encodeURIComponent(number.trim())}`, { method: "GET" }),
      "train timetable",
    ),
  getNetworkRecovery: async (body: NetworkRecoveryRequest): Promise<NetworkRecoveryResponse> =>
    validate(
      networkRecoveryResponse,
      await request("/recovery/network", { method: "POST", body }),
      "timetable alternatives",
    ),
  listJourneys: async (headers?: Record<string, string>) =>
    request("/journeys", { method: "GET", ...(headers ? { headers } : {}) }),
  createJourney: async (body: unknown, headers?: Record<string, string>) =>
    request("/journeys", { method: "POST", body, ...(headers ? { headers } : {}) }),
  deleteJourney: async (journeyId: string, headers?: Record<string, string>) =>
    request(`/journeys/${encodeURIComponent(journeyId)}`, {
      method: "DELETE",
      ...(headers ? { headers } : {}),
    }),
};

/** Sends a hand-written request and returns the raw answer; used by the backend console. */
export function callEndpoint(id: EndpointId, body?: unknown) {
  const endpoint = ENDPOINTS.find((item) => item.id === id);
  if (!endpoint) throw new ApiError(`Unknown endpoint: ${id}`, "invalid");
  return request(endpoint.path, {
    method: endpoint.method,
    ...(endpoint.method === "POST" ? { body } : {}),
    ...(id === "evaluation" ? { timeoutMs: EVALUATION_TIMEOUT_MS } : {}),
  });
}
