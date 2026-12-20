import { useSyncExternalStore } from "react";

/**
 * Runtime configuration for the Fog Mode data layer. This is the only place that knows
 * where the FastAPI backend lives and whether the screens read mock or live data.
 *
 * Defaults come from environment variables (see .env.example):
 *   VITE_FOGMODE_API_BASE_URL  e.g. http://127.0.0.1:8000 (fallback alias: VITE_API_BASE_URL)
 *   VITE_FOGMODE_DATA_MODE     "mock" (default) or "live"
 * Both can also be changed in the Tech Lab; that choice stays in this browser.
 */
export const DATA_MODES = ["mock", "live"] as const;
export type DataMode = (typeof DATA_MODES)[number];

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readSaved(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    // Storage can be blocked; fall back to the environment value.
    return null;
  }
}

function writeSaved(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Ignore: the value simply will not persist.
  }
  listeners.forEach((listener) => listener());
}

/* Backend address */

function normalise(url: string) {
  return url.trim().replace(/\/+$/, "");
}

const ENV_BASE_URL = normalise(
  (import.meta.env["VITE_FOGMODE_API_BASE_URL"] as string | undefined) ??
    (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ??
    "",
);
const BASE_URL_KEY = "fogmode.apiBaseUrl";

export function getApiBaseUrl(): string {
  return readSaved(BASE_URL_KEY) || ENV_BASE_URL;
}

export function setApiBaseUrl(url: string) {
  writeSaved(BASE_URL_KEY, normalise(url));
}

/** The current backend address; empty string when no backend is connected. */
export function useApiBaseUrl() {
  return useSyncExternalStore(subscribe, getApiBaseUrl, () => ENV_BASE_URL);
}

/* Mock or live data */

function toDataMode(value: string | null | undefined): DataMode | null {
  return value === "mock" || value === "live" ? value : null;
}

const ENV_DATA_MODE: DataMode =
  toDataMode(import.meta.env["VITE_FOGMODE_DATA_MODE"] as string | undefined) ?? "mock";
const DATA_MODE_KEY = "fogmode.dataMode";

export function getDataMode(): DataMode {
  return toDataMode(readSaved(DATA_MODE_KEY)) ?? ENV_DATA_MODE;
}

export function setDataMode(mode: DataMode) {
  writeSaved(DATA_MODE_KEY, mode);
}

/** Whether the journey screens read the mock journey or the live backend. */
export function useDataMode() {
  return useSyncExternalStore(subscribe, getDataMode, () => ENV_DATA_MODE);
}
