import type {
  EvaluationRunRequest,
  EvaluationRunResponse,
  HealthStatus,
  RecoveryOptionsRequest,
  RecoveryOptionsResponse,
  ScenarioSummary,
  SimulationRunRequest,
  SimulationRunResponse,
} from "../types/api";

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as {
      detail?: string | Array<{ msg?: string; loc?: Array<string | number> }>;
    };
    if (typeof payload.detail === "string") {
      return payload.detail;
    }
    if (Array.isArray(payload.detail) && payload.detail.length > 0) {
      return payload.detail
        .map((item) => {
          const field = item.loc ? item.loc.join(".") : "input";
          return `${field}: ${item.msg ?? "invalid value"}`;
        })
        .join("; ");
    }
  } catch {
    // Response was not JSON; fall through to HTTP status text.
  }
  return `Request failed with HTTP ${response.status} ${response.statusText}`.trim();
}

async function requestJson<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: {
        "Content-Type": "application/json",
        ...(options?.headers ?? {}),
      },
      ...options,
    });
  } catch (err: unknown) {
    const reason =
      err instanceof Error ? err.message : "Network connection failed";
    throw new ApiError(
      `Backend API unavailable at ${API_BASE_URL} (${reason}). Ensure FastAPI is running.`
    );
  }

  if (!response.ok) {
    const detail = await parseErrorMessage(response);
    throw new ApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export function fetchHealthStatus(): Promise<HealthStatus> {
  return requestJson<HealthStatus>("/health");
}

export function fetchSimulationScenarios(): Promise<ScenarioSummary[]> {
  return requestJson<ScenarioSummary[]>("/simulation/scenarios");
}

export function runSimulation(
  payload: SimulationRunRequest
): Promise<SimulationRunResponse> {
  return requestJson<SimulationRunResponse>("/simulation/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runEvaluation(
  payload: EvaluationRunRequest = {}
): Promise<EvaluationRunResponse> {
  return requestJson<EvaluationRunResponse>("/evaluation/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchRecoveryOptions(
  payload: RecoveryOptionsRequest
): Promise<RecoveryOptionsResponse> {
  return requestJson<RecoveryOptionsResponse>("/recovery/options", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
