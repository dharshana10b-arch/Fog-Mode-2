import { useSyncExternalStore } from "react";

import type { SavedJourney, SavedJourneySummary } from "@/types/fogmode";

import { getApiBaseUrl } from "./config";
import { fogmodeApi } from "./fogmodeApi";

/**
 * Passenger journey persistence:
 * - Tries the backend `/journeys` API (DynamoDB on AWS Lambda, in-memory locally)
 *   when an API base URL is configured.
 * - Falls back silently to browser localStorage if unreachable or unset.
 */
const STORAGE_KEY = "fogmode.journeyHistory.v1";
const DISPLAY_NAME_KEY = "fogmode.displayName.v1";
const GUEST_ID_KEY = "fogmode.guestPassengerId.v1";
const MAX_ITEMS = 25;

const EMPTY: SavedJourney[] = [];
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedList: SavedJourney[] = EMPTY;

type AuthHeaderProvider = () => Record<string, string>;
let authHeaderProvider: AuthHeaderProvider | null = null;

export function registerAuthHeaderProvider(provider: AuthHeaderProvider | null) {
  authHeaderProvider = provider;
}

function getGuestPassengerId(): string {
  if (typeof window === "undefined") return "guest";
  try {
    let existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (!existing) {
      existing = `guest-${Math.random().toString(36).slice(2, 10)}`;
      window.localStorage.setItem(GUEST_ID_KEY, existing);
    }
    return existing;
  } catch {
    return "guest";
  }
}

function buildAuthHeaders(): Record<string, string> {
  if (authHeaderProvider) {
    const provided = authHeaderProvider();
    if (Object.keys(provided).length > 0) return provided;
  }
  return { "X-Passenger-Id": getGuestPassengerId() };
}

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isValidEntry(item: unknown): item is SavedJourney {
  if (typeof item !== "object" || item === null) return false;
  const candidate = item as Partial<SavedJourney>;
  const hasSettings =
    typeof candidate.settings === "object" &&
    candidate.settings !== null &&
    typeof candidate.settings.scenarioId === "string";
  const hasCustom =
    typeof candidate.custom === "object" &&
    candidate.custom !== null &&
    typeof candidate.custom.scheduledArrival === "string" &&
    typeof candidate.custom.connectingDeparture === "string";
  return (
    typeof candidate.id === "string" &&
    typeof candidate.label === "string" &&
    typeof candidate.createdAt === "string" &&
    typeof candidate.origin === "string" &&
    typeof candidate.interchange === "string" &&
    typeof candidate.destination === "string" &&
    (hasSettings || hasCustom)
  );
}

function fromRemoteItem(raw: unknown): SavedJourney | null {
  if (typeof raw !== "object" || raw === null) return null;
  const item = raw as Record<string, unknown>;
  const id = typeof item["journeyId"] === "string" ? item["journeyId"] : null;
  if (!id) return null;
  const converted: unknown = {
    id,
    label: item["label"],
    createdAt: item["createdAt"],
    origin: item["origin"],
    interchange: item["interchange"],
    destination: item["destination"],
    ...(typeof item["firstTrainDeparture"] === "string"
      ? { firstTrainDeparture: item["firstTrainDeparture"] }
      : {}),
    ...(item["settings"] ? { settings: item["settings"] } : {}),
    ...(item["custom"] ? { custom: item["custom"] } : {}),
    ...(item["lastSummary"] ? { lastSummary: item["lastSummary"] } : {}),
  };
  return isValidEntry(converted) ? converted : null;
}

export function getJourneyHistory(): SavedJourney[] {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedList;
    cachedRaw = raw;
    if (!raw) {
      cachedList = EMPTY;
      return cachedList;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      cachedList = EMPTY;
      return cachedList;
    }
    cachedList = parsed.filter(isValidEntry).slice(0, MAX_ITEMS);
    return cachedList;
  } catch {
    return EMPTY;
  }
}

function writeHistory(items: SavedJourney[]) {
  const trimmed = items.slice(0, MAX_ITEMS);
  if (typeof window !== "undefined") {
    try {
      const serialized = JSON.stringify(trimmed);
      window.localStorage.setItem(STORAGE_KEY, serialized);
      cachedRaw = serialized;
      cachedList = trimmed;
    } catch {
      cachedList = trimmed;
    }
  } else {
    cachedList = trimmed;
  }
  notify();
}

export function saveJourneyToHistory(entry: Omit<SavedJourney, "id" | "createdAt">): SavedJourney {
  const id = `J-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const saved: SavedJourney = {
    ...entry,
    id,
    createdAt: new Date().toISOString(),
  };
  writeHistory([saved, ...getJourneyHistory()]);

  // Best-effort remote sync to /journeys; silent fallback to localStorage on failure.
  if (getApiBaseUrl()) {
    void fogmodeApi
      .createJourney(
        {
          journeyId: saved.id,
          label: saved.label,
          origin: saved.origin,
          interchange: saved.interchange,
          destination: saved.destination,
          ...(saved.firstTrainDeparture ? { firstTrainDeparture: saved.firstTrainDeparture } : {}),
          ...(saved.settings ? { settings: saved.settings } : {}),
          ...(saved.custom ? { custom: saved.custom } : {}),
          ...(saved.lastSummary ? { lastSummary: saved.lastSummary } : {}),
        },
        buildAuthHeaders(),
      )
      .catch(() => {
        // Keep local copy silently.
      });
  }
  return saved;
}

export async function syncJourneysFromRemote(): Promise<SavedJourney[]> {
  if (!getApiBaseUrl()) return getJourneyHistory();
  try {
    const raw = await fogmodeApi.listJourneys(buildAuthHeaders());
    if (!Array.isArray(raw)) return getJourneyHistory();
    const mapped = raw.map(fromRemoteItem).filter((item): item is SavedJourney => item !== null);
    writeHistory(mapped);
    return mapped;
  } catch {
    return getJourneyHistory();
  }
}

export function updateJourneyHistorySummary(id: string, summary: SavedJourneySummary) {
  const current = getJourneyHistory();
  const target = current.find((item) => item.id === id);
  if (!target) return;
  const unchanged =
    target.lastSummary &&
    target.lastSummary.risk === summary.risk &&
    target.lastSummary.connectionMissed === summary.connectionMissed &&
    target.lastSummary.actualArrival === summary.actualArrival &&
    target.lastSummary.simulatedTime === summary.simulatedTime;
  if (unchanged) return;
  writeHistory(current.map((item) => (item.id === id ? { ...item, lastSummary: summary } : item)));
}

export function removeJourneyFromHistory(id: string) {
  writeHistory(getJourneyHistory().filter((item) => item.id !== id));
  if (getApiBaseUrl()) {
    void fogmodeApi.deleteJourney(id, buildAuthHeaders()).catch(() => {
      // Already removed locally; ignore remote failure silently.
    });
  }
}

export function clearJourneyHistory() {
  const existing = getJourneyHistory();
  if (getApiBaseUrl()) {
    for (const item of existing) {
      void fogmodeApi.deleteJourney(item.id, buildAuthHeaders()).catch(() => {
        // Silent fallback.
      });
    }
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      cachedRaw = null;
      cachedList = EMPTY;
    } catch {
      cachedList = EMPTY;
    }
  } else {
    cachedList = EMPTY;
  }
  notify();
}

export function useJourneyHistory(): SavedJourney[] {
  return useSyncExternalStore(subscribe, getJourneyHistory, () => EMPTY);
}

/* Local guest display name (NOT real authentication) */
export function getLocalDisplayName(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(DISPLAY_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function setLocalDisplayName(name: string) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = name.trim();
    if (trimmed) window.localStorage.setItem(DISPLAY_NAME_KEY, trimmed);
    else window.localStorage.removeItem(DISPLAY_NAME_KEY);
  } catch {
    // Ignore storage errors.
  }
  notify();
}

export function useLocalDisplayName(): string {
  return useSyncExternalStore(subscribe, getLocalDisplayName, () => "");
}
