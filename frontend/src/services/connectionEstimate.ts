import type { JourneySnapshot, RiskLevel } from "@/types/fogmode";

export interface CustomJourneyInput {
  label?: string;
  origin: string;
  interchange: string;
  destination: string;
  firstTrainNumber: string;
  firstTrainName: string;
  connectingTrainNumber: string;
  connectingTrainName: string;
  /** Wall-clock time "HH:MM" */
  scheduledArrival: string;
  /** Wall-clock time "HH:MM" */
  connectingDeparture: string;
  /** Optional scheduled arrival of connecting train at destination ("HH:MM"). */
  connectingArrival?: string | null;
  /** Minimum minutes required to change trains (default 20). */
  minTransferMinutes: number;
  /** Optional entered delay in minutes (0 if on time, null if unknown). */
  expectedDelayMinutes?: number | null;
}

export interface ConnectionEstimate {
  scheduledBufferMinutes: number;
  delayMinutes: number | null;
  expectedArrival: string | null;
  availableTransferMinutes: number | null;
  risk: RiskLevel;
  headline: string;
  explanation: string;
  latestActionTime: string;
  minutesToDeadline: number;
  minutesToDeparture: number;
}

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function toMinutes(hhmm: string): number {
  const match = TIME_RE.exec(hhmm.trim());
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutes(total: number): string {
  const wrapped = ((Math.round(total) % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function isValidClockTime(value: string): boolean {
  return TIME_RE.test(value.trim());
}

export function validateStepStations(input: {
  origin: string;
  interchange: string;
  destination: string;
}): string | null {
  const origin = input.origin.trim().toUpperCase();
  const interchange = input.interchange.trim().toUpperCase();
  const destination = input.destination.trim().toUpperCase();
  if (!origin || !interchange || !destination) {
    return "Enter your start, change, and destination stations.";
  }
  if (origin === interchange) {
    return "Your start and change stations must be different.";
  }
  if (interchange === destination) {
    return "Your change station and destination must be different.";
  }
  if (origin === destination) {
    return "Your start station and destination must be different.";
  }
  return null;
}

export function validateStepTrains(input: {
  firstTrainNumber: string;
  firstTrainName: string;
  connectingTrainNumber: string;
  connectingTrainName: string;
}): string | null {
  if (!input.firstTrainNumber.trim() || !input.firstTrainName.trim()) {
    return "Enter the number and name for your first train.";
  }
  if (!input.connectingTrainNumber.trim() || !input.connectingTrainName.trim()) {
    return "Enter the number and name for your connecting train.";
  }
  if (
    input.firstTrainNumber.trim().toUpperCase() === input.connectingTrainNumber.trim().toUpperCase()
  ) {
    return "Your two train numbers must be different.";
  }
  return null;
}

export function validateStepTimes(input: {
  scheduledArrival: string;
  connectingDeparture: string;
  minTransferMinutes: number;
  expectedDelayMinutes?: number | null;
}): string | null {
  if (!isValidClockTime(input.scheduledArrival)) {
    return "Enter a valid scheduled arrival time (HH:MM).";
  }
  if (!isValidClockTime(input.connectingDeparture)) {
    return "Enter a valid connecting departure time (HH:MM).";
  }
  if (!Number.isFinite(input.minTransferMinutes) || input.minTransferMinutes < 0) {
    return "Minimum time to change trains cannot be negative.";
  }
  if (
    input.expectedDelayMinutes !== undefined &&
    input.expectedDelayMinutes !== null &&
    (!Number.isFinite(input.expectedDelayMinutes) || input.expectedDelayMinutes < 0)
  ) {
    return "Delay must be 0 or a positive number of minutes.";
  }
  return null;
}

/**
 * Pure frontend estimate computed strictly from the passenger's entered times.
 * Handles overnight wrap (e.g., arrival 23:45, departure 00:30 = 45 min).
 */
export function estimateConnectionFromTimes(input: CustomJourneyInput): ConnectionEstimate {
  const arrMin = toMinutes(input.scheduledArrival);
  let depMin = toMinutes(input.connectingDeparture);
  if (depMin <= arrMin) {
    depMin += 1440;
  }

  const scheduledBufferMinutes = depMin - arrMin;
  const minTransfer = Math.max(0, Math.round(input.minTransferMinutes));
  const rawDelay = input.expectedDelayMinutes;
  const delayMinutes = rawDelay === undefined ? 0 : rawDelay === null ? null : Math.round(rawDelay);

  const deadlineMin = depMin - minTransfer;
  const latestActionTime = formatMinutes(deadlineMin);

  if (delayMinutes === null) {
    return {
      scheduledBufferMinutes,
      delayMinutes: null,
      expectedArrival: null,
      availableTransferMinutes: null,
      risk: "UNCERTAIN",
      headline: "Delay not entered yet",
      explanation: `Scheduled time to change is ${scheduledBufferMinutes} min (needs at least ${minTransfer} min). Estimate from your entered times.`,
      latestActionTime,
      minutesToDeadline: scheduledBufferMinutes - minTransfer,
      minutesToDeparture: scheduledBufferMinutes,
    };
  }

  const expectedArrMin = arrMin + delayMinutes;
  const availableTransferMinutes = depMin - expectedArrMin;
  const marginAboveMin = availableTransferMinutes - minTransfer;
  const expectedArrival = formatMinutes(expectedArrMin);

  let risk: RiskLevel;
  let headline: string;
  let explanation: string;

  if (availableTransferMinutes < minTransfer) {
    risk = "CRITICAL";
    headline = "Likely to miss your connection";
    explanation =
      availableTransferMinutes <= 0
        ? `${delayMinutes} min late — your first train arrives after the connecting train departs.`
        : `${delayMinutes} min late, leaving only ${availableTransferMinutes} min to change (needs ${minTransfer} min).`;
  } else if (marginAboveMin < 10) {
    risk = "WARNING";
    headline = "Very tight connection";
    explanation =
      delayMinutes > 0
        ? `${delayMinutes} min late, leaving ${availableTransferMinutes} min to change (needs ${minTransfer} min).`
        : `Only ${availableTransferMinutes} min to change trains (needs ${minTransfer} min).`;
  } else if (marginAboveMin < 20 || delayMinutes >= 15) {
    risk = "WATCH";
    headline = "Keep an eye on your connection";
    explanation =
      delayMinutes > 0
        ? `${delayMinutes} min late, but you still have ${availableTransferMinutes} min to change.`
        : `On time with ${availableTransferMinutes} min to change trains.`;
  } else {
    risk = "SAFE";
    headline = "Connection looks comfortable";
    explanation =
      delayMinutes > 0
        ? `${delayMinutes} min late, but you still have ${availableTransferMinutes} min to change.`
        : `On time, with ${availableTransferMinutes} min to change trains.`;
  }

  return {
    scheduledBufferMinutes,
    delayMinutes,
    expectedArrival,
    availableTransferMinutes,
    risk,
    headline,
    explanation,
    latestActionTime,
    minutesToDeadline: marginAboveMin,
    minutesToDeparture: availableTransferMinutes,
  };
}

const SAMPLE_DATE = "2026-12-18";

function toSampleIso(hhmm: string, dayOffset = 0): string {
  const mins = toMinutes(hhmm);
  const total = mins + dayOffset * 1440;
  const days = Math.floor(total / 1440);
  const rem = ((total % 1440) + 1440) % 1440;
  const base = new Date(`${SAMPLE_DATE}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  const hh = String(Math.floor(rem / 60)).padStart(2, "0");
  const mm = String(rem % 60).padStart(2, "0");
  return `${base.toISOString().slice(0, 10)}T${hh}:${mm}:00Z`;
}

export function buildCustomJourneySnapshot(input: CustomJourneyInput): JourneySnapshot {
  const est = estimateConnectionFromTimes(input);
  const firstTrain = `${input.firstTrainNumber.trim()} ${input.firstTrainName.trim()}`.trim();
  const connTrain =
    `${input.connectingTrainNumber.trim()} ${input.connectingTrainName.trim()}`.trim();

  const arrMin = toMinutes(input.scheduledArrival);
  const depMin = toMinutes(input.connectingDeparture);
  const depDayOffset = depMin <= arrMin ? 1 : 0;
  const etaDayOffset =
    est.delayMinutes !== null ? Math.floor((arrMin + est.delayMinutes) / 1440) : 0;
  const connectingDepartureIso = toSampleIso(input.connectingDeparture.trim(), depDayOffset);
  const estimatedArrivalIso = est.expectedArrival
    ? toSampleIso(est.expectedArrival, etaDayOffset)
    : null;
  const currentSimulatedTimeIso = estimatedArrivalIso ?? toSampleIso(input.scheduledArrival.trim());
  const needsRecovery =
    est.risk === "WARNING" || est.risk === "CRITICAL" || est.risk === "UNCERTAIN";

  return {
    risk: est.risk,
    headline: est.headline,
    explanation: est.explanation,
    ...(needsRecovery
      ? {
          recoveryQuery: {
            at: currentSimulatedTimeIso,
            connectingTrain: input.connectingTrainNumber.trim(),
            connectingDeparture: connectingDepartureIso,
            estimatedArrival: estimatedArrivalIso,
            minTransferMinutes: input.minTransferMinutes,
            risk: est.risk,
            missProbability: null,
          },
        }
      : {}),
    journey: {
      origin: input.origin.trim().toUpperCase(),
      connectingStation: input.interchange.trim().toUpperCase(),
      destination: input.destination.trim().toUpperCase(),
      inboundTrain: firstTrain,
      connectingTrain: connTrain,
      scheduledDeparture: null,
      scheduledArrival: input.scheduledArrival.trim(),
      estimatedArrival: est.expectedArrival,
      connectingDeparture: input.connectingDeparture.trim(),
      ...(input.connectingArrival ? { connectingArrival: input.connectingArrival.trim() } : {}),
      connectingTrainNumber: input.connectingTrainNumber.trim(),
      platform: null,
    },
    eta: {
      points:
        est.delayMinutes === null
          ? []
          : [
              {
                at: input.scheduledArrival.trim(),
                delayMinutes: est.delayMinutes,
                lowMinutes: est.delayMinutes,
                highMinutes: est.delayMinutes,
              },
            ],
      bufferMinutes: est.scheduledBufferMinutes,
      rangeLabel: "Entered time only",
      freshnessSeconds: est.delayMinutes === null ? null : 0,
      stale: false,
    },
    fog: {
      condition: "Not available for custom times",
      visibilityMeters: null,
      observationAgeMinutes: null,
      intensity: 0,
      effect: "Weather updates are not connected for manually entered journeys.",
    },
    deadline: {
      latestActionTime: est.latestActionTime,
      minutesToDeadline: est.minutesToDeadline,
      minutesToDeparture: est.minutesToDeparture,
      reason: `Calculated from your entered connecting departure (${input.connectingDeparture.trim()}) minus your minimum transfer time (${input.minTransferMinutes} min).`,
    },
    recovery: [],
  };
}
