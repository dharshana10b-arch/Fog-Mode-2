import { useSyncExternalStore } from "react";

import type { PassengerJourneyMeta, SimulationSettings, Stations } from "@/types/fogmode";

/**
 * What the visitor has chosen for the live backend in this visit: the simulation to run,
 * optional passenger corridor metadata (origin/interchange/destination), and the stations
 * for recovery searches. Kept in memory only; nothing here is backend data.
 */
interface LiveSession {
  /** Null runs the first scenario the backend lists, with its own settings. */
  settings: SimulationSettings | null;
  stations: Stations;
  journeyMeta: PassengerJourneyMeta | null;
  activeHistoryId: string | null;
}

const INITIAL: LiveSession = {
  settings: null,
  stations: { current: "", destination: "" },
  journeyMeta: null,
  activeHistoryId: null,
};
let session = INITIAL;
const listeners = new Set<() => void>();

function update(next: Partial<LiveSession>) {
  session = { ...session, ...next };
  listeners.forEach((listener) => listener());
}

export function setSimulationSettings(settings: SimulationSettings | null) {
  update({ settings });
}

export function setJourneyMeta(journeyMeta: PassengerJourneyMeta | null) {
  update({ journeyMeta });
}

export function setActiveHistoryId(activeHistoryId: string | null) {
  update({ activeHistoryId });
}

export function setStations(stations: Stations) {
  update({
    stations: {
      current: stations.current.trim().toUpperCase(),
      destination: stations.destination.trim().toUpperCase(),
    },
  });
}

export function activatePassengerJourney(
  settings: SimulationSettings,
  meta: PassengerJourneyMeta,
  historyId: string | null,
) {
  update({
    settings,
    journeyMeta: meta,
    activeHistoryId: historyId,
    stations: {
      current: meta.interchange.trim().toUpperCase(),
      destination: meta.destination.trim().toUpperCase(),
    },
  });
}

export function resetLiveSession() {
  update(INITIAL);
}

export function useLiveSession(): LiveSession {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => session,
    () => INITIAL,
  );
}
