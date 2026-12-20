import { getApiBaseUrl } from "./config";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: "not-configured" | "network" | "timeout" | "http" | "parse" | "invalid",
    readonly status?: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const TIMEOUT_MS = 20_000;

/** Turns a FastAPI error body ({"detail": "..."} or a list of validation issues) into a sentence. */
function describeErrorBody(text: string): string {
  try {
    const detail = (JSON.parse(text) as { detail?: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((issue: { loc?: unknown[]; msg?: unknown }) => {
          const field = Array.isArray(issue.loc) ? issue.loc.slice(1).join(".") : "";
          return field ? `${field}: ${String(issue.msg)}` : String(issue.msg);
        })
        .join("; ");
    }
  } catch {
    // Not JSON: fall through to the raw text.
  }
  return text.slice(0, 300);
}

/** One JSON request to the Fog Mode backend. Every API call in the app goes through here. */
export async function request(
  path: string,
  init: {
    method: "GET" | "POST" | "DELETE";
    body?: unknown;
    timeoutMs?: number;
    headers?: Record<string, string>;
  },
) {
  const base = getApiBaseUrl();
  if (!base) {
    throw new ApiError(
      "No backend address is set yet. Add it on the Live Simulation page, under Simulation service.",
      "not-configured",
    );
  }

  const timeoutMs = init.timeoutMs ?? TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${base}${path}`, {
      method: init.method,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      ...(init.method === "POST" ? { body: JSON.stringify(init.body ?? {}) } : {}),
    });
    text = await response.text();
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        `The backend did not answer within ${Math.round(timeoutMs / 1000)} seconds.`,
        "timeout",
      );
    }
    throw new ApiError(
      `Could not reach the backend at ${base}. Check that it is running and that its CORS_ORIGINS setting allows this site.`,
      "network",
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    const detail = describeErrorBody(text);
    throw new ApiError(
      `The backend answered with an error (${response.status}).${detail ? ` ${detail}` : ""}`,
      "http",
      response.status,
    );
  }
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError("The backend answer was not valid JSON.", "parse");
  }
}
