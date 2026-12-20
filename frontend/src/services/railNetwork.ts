import { fogmodeApi } from "./fogmodeApi";
import type {
  NetworkRecoveryOption,
  NetworkRecoveryRequest,
  NetworkRecoveryResponse,
  StationSummary,
  TrainLookupResponse,
  TrainStop,
} from "./schemas";

export const TIMETABLE_DISCLAIMER = "Timetable data from a public dataset, may be out of date.";
export const UNKNOWN_SEAT_NOTE = "Seat availability not available; check before boarding.";
export const SUGGESTION_NOT_BOOKED = "Suggestion only, not booked";
export const NO_NETWORK_RESULTS_TEXT =
  "No direct or one-change trains found in our timetable data.";

export interface StationOption {
  code: string;
  name: string;
  label: string;
}

export interface NetworkLegView {
  trainNumber: string;
  trainName: string;
  fromStation: string;
  fromStationName: string;
  toStation: string;
  toStationName: string;
  departure: string;
  arrival: string;
  departureDayOffset: number;
  arrivalDayOffset: number;
  durationMinutes: number;
}

export interface NetworkOptionView {
  id: string;
  isDirect: boolean;
  primaryTrainNumber: string;
  primaryTrainName: string;
  departs: string;
  arrives: string;
  arrivalDayOffset: number;
  changeStation: string | null;
  changeStationName: string | null;
  transferMinutes: number;
  totalDurationMinutes: number;
  laterThanPlannedMinutes: number | null;
  deltaLabel: string | null;
  reservationStatus: "UNKNOWN";
  note: string;
  legs: NetworkLegView[];
}

export function mapStations(rows: StationSummary[]): StationOption[] {
  return rows.map((row) => ({
    code: row.code.trim().toUpperCase(),
    name: row.name.trim(),
    label: `${row.code.trim().toUpperCase()} — ${row.name.trim()}`,
  }));
}

export function extractStationCode(raw: string): string {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed) return "";
  const token = trimmed.split(/[\s—-]+/)[0];
  return token || trimmed;
}

export function findStopForStation(
  train: TrainLookupResponse,
  stationCode: string,
): TrainStop | null {
  const code = extractStationCode(stationCode);
  if (!code) return null;
  return train.stops.find((s) => s.station_code.trim().toUpperCase() === code) ?? null;
}

export function getTrainAutofillTimes(
  train: TrainLookupResponse,
  options: { interchange?: string; destination?: string },
): {
  name: string;
  interchangeArrival: string | null;
  interchangeDeparture: string | null;
  destinationArrival: string | null;
} {
  const interchangeStop = options.interchange
    ? findStopForStation(train, options.interchange)
    : null;
  const destinationStop = options.destination
    ? findStopForStation(train, options.destination)
    : null;
  return {
    name: train.name.trim(),
    interchangeArrival: interchangeStop
      ? (interchangeStop.arrival ?? interchangeStop.departure ?? null)
      : null,
    interchangeDeparture: interchangeStop
      ? (interchangeStop.departure ?? interchangeStop.arrival ?? null)
      : null,
    destinationArrival: destinationStop
      ? (destinationStop.arrival ?? destinationStop.departure ?? null)
      : null,
  };
}

export function formatPlanDelta(minutes: number | null | undefined): string | null {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return null;
  }
  const rounded = Math.round(minutes);
  if (rounded <= 0) {
    return "on time with plan";
  }
  return `arrives ~${rounded} min later than planned`;
}

export function toNetworkRecoveryRequest(params: {
  fromStation: string;
  toStation: string;
  earliestDeparture: string;
  plannedArrival?: string | null;
  maxResults?: number;
}): NetworkRecoveryRequest {
  const planned = params.plannedArrival?.trim() || null;
  return {
    from_station: extractStationCode(params.fromStation),
    to_station: extractStationCode(params.toStation),
    earliest_departure: params.earliestDeparture.trim(),
    ...(planned ? { planned_arrival: planned } : {}),
    max_results: params.maxResults ?? 8,
  };
}

function mapNetworkOption(option: NetworkRecoveryOption): NetworkOptionView {
  const legs: NetworkLegView[] = option.legs.map((leg) => ({
    trainNumber: leg.train_number,
    trainName: leg.train_name,
    fromStation: leg.from_station,
    fromStationName: leg.from_station_name ?? leg.from_station,
    toStation: leg.to_station,
    toStationName: leg.to_station_name ?? leg.to_station,
    departure: leg.departure,
    arrival: leg.arrival,
    departureDayOffset: leg.departure_day_offset,
    arrivalDayOffset: leg.arrival_day_offset,
    durationMinutes: leg.duration_minutes,
  }));
  const first = legs[0]!;
  const last = legs[legs.length - 1]!;
  const later = option.later_than_planned_minutes ?? null;
  const id = legs.map((l) => `${l.trainNumber}:${l.fromStation}-${l.toStation}`).join("|");

  return {
    id,
    isDirect: legs.length === 1 && !option.stops_change,
    primaryTrainNumber: first.trainNumber,
    primaryTrainName: first.trainName,
    departs: first.departure,
    arrives: option.arrival || last.arrival,
    arrivalDayOffset: option.arrival_day_offset,
    changeStation: option.stops_change ?? null,
    changeStationName: option.stops_change_name ?? option.stops_change ?? null,
    transferMinutes: Math.round(option.transfer_minutes),
    totalDurationMinutes: Math.round(option.total_duration_minutes),
    laterThanPlannedMinutes: later,
    deltaLabel: formatPlanDelta(later),
    // Timetable dataset has no seat data; never represent seats as free/confirmed.
    reservationStatus: "UNKNOWN",
    note: option.note || UNKNOWN_SEAT_NOTE,
    legs,
  };
}

export function mapNetworkRecoveryResponse(
  response: NetworkRecoveryResponse,
  options?: { excludeTrainNumber?: string | null },
): NetworkOptionView[] {
  const excluded = options?.excludeTrainNumber?.trim();
  return response.options
    .filter((opt) => {
      if (!excluded) return true;
      // Exclude the passenger's own direct train when checking "if you miss it" from its departure.
      if (opt.legs.length === 1 && opt.legs[0]?.train_number.trim() === excluded) {
        return false;
      }
      return true;
    })
    .map(mapNetworkOption);
}

/** Silent autocomplete lookup — returns [] on any failure so free text keeps working. */
export async function fetchStationSuggestions(q: string, limit = 8): Promise<StationOption[]> {
  const trimmed = q.trim();
  if (!trimmed) return [];
  try {
    return mapStations(await fogmodeApi.searchStations(trimmed, limit));
  } catch (error) {
    console.warn("Station lookup unavailable; using free text.", error);
    return [];
  }
}

/** Silent train timetable lookup — returns null on 404 or unreachable API. */
export async function fetchTrainDetails(number: string): Promise<TrainLookupResponse | null> {
  const trimmed = number.trim();
  if (trimmed.length < 3) return null;
  try {
    return await fogmodeApi.getTrain(trimmed);
  } catch {
    return null;
  }
}

/**
 * Queries CC0 timetable recovery. Never throws raw errors to passenger screens.
 * `reachable: false` signals the caller to fall back silently to sample data / empty state.
 */
export async function fetchNetworkRecovery(
  request: NetworkRecoveryRequest,
  options?: { excludeTrainNumber?: string | null },
): Promise<{ reachable: boolean; options: NetworkOptionView[] }> {
  try {
    const res = await fogmodeApi.getNetworkRecovery(request);
    return {
      reachable: true,
      options: mapNetworkRecoveryResponse(res, options),
    };
  } catch (error) {
    console.warn("Timetable alternatives unavailable.", error);
    return { reachable: false, options: [] };
  }
}
