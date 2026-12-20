import type { EtaPoint, JourneySnapshot, RecoveryOption, RiskLevel } from "@/types/fogmode";

/**
 * TEMPORARY MOCK DATA — for visual development only.
 *
 * Nothing here comes from the Fog Mode backend or from any real railway. Stations, trains,
 * times and statuses are invented placeholders so the interface can be designed. Delete this
 * file once src/services/adapters.ts maps real backend responses.
 */

const JOURNEY = {
  origin: "Shirakaba",
  connectingStation: "Yukimori Junction",
  destination: "Kitahara Terminal",
  inboundTrain: "Mock Express 412",
  connectingTrain: "Mock Local 27",
  scheduledDeparture: "16:20",
  scheduledArrival: "18:42",
  connectingDeparture: "18:54",
  platform: "Platform 3",
};
const BUFFER_MINUTES = 12;
const PREDICTION_TIMES = ["17:40", "17:50", "18:00", "18:10", "18:20", "18:30"];

function clock(base: string, addMinutes: number) {
  const [h = 0, m = 0] = base.split(":").map(Number);
  const total = h * 60 + m + addMinutes;
  const hh = Math.floor(total / 60) % 24;
  return `${String(hh).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Draws a believable prediction history that ends at the given delay and range. */
function etaHistory(delays: number[], spreads: number[]): EtaPoint[] {
  return PREDICTION_TIMES.map((at, i) => {
    const delay = delays[i] ?? 0;
    const spread = spreads[i] ?? 0;
    return {
      at,
      delayMinutes: delay,
      lowMinutes: Math.max(0, delay - spread),
      highMinutes: delay + spread * 1.4,
    };
  });
}

const RECOVERY: Record<"calm" | "tight" | "missed", RecoveryOption[]> = {
  calm: [
    {
      train: "Mock Local 31",
      departs: "19:24",
      arrives: "20:10",
      status: "CONFIRMED",
      note: "Next service on the same line",
    },
    {
      train: "Mock Rapid 8",
      departs: "19:40",
      arrives: "20:05",
      status: "RAC",
      note: "Faster, seat shared until confirmed",
    },
    {
      train: "Mock Night 2",
      departs: "21:15",
      arrives: "22:02",
      status: "UNKNOWN",
      note: "Status not yet reported",
    },
  ],
  tight: [
    {
      train: "Mock Local 31",
      departs: "19:24",
      arrives: "20:10",
      status: "CONFIRMED",
      note: "Safest fallback, 30 min later",
    },
    {
      train: "Mock Rapid 8",
      departs: "19:40",
      arrives: "20:05",
      status: "RAC",
      note: "Arrives earlier than Local 31",
    },
    {
      train: "Mock Limited 14",
      departs: "20:05",
      arrives: "20:41",
      status: "WAITLISTED",
      note: "Position may not clear",
    },
    {
      train: "Mock Night 2",
      departs: "21:15",
      arrives: "22:02",
      status: "UNKNOWN",
      note: "Status not yet reported",
    },
  ],
  missed: [
    {
      train: "Mock Local 31",
      departs: "19:24",
      arrives: "20:10",
      status: "WAITLISTED",
      note: "Filling quickly",
    },
    {
      train: "Mock Rapid 8",
      departs: "19:40",
      arrives: "20:05",
      status: "UNAVAILABLE",
      note: "No places left",
    },
    {
      train: "Mock Limited 14",
      departs: "20:05",
      arrives: "20:41",
      status: "CONFIRMED",
      note: "Recommended recovery option",
    },
    {
      train: "Mock Night 2",
      departs: "21:15",
      arrives: "22:02",
      status: "RAC",
      note: "Last service tonight",
    },
  ],
};

interface Draft {
  headline: string;
  explanation: string;
  delays: number[];
  spreads: number[];
  freshnessSeconds: number;
  fog: JourneySnapshot["fog"];
  minutesToDeadline: number;
  minutesToDeparture: number;
  reason: string;
  recovery: RecoveryOption[];
}

const DRAFTS: Record<RiskLevel, Draft> = {
  SAFE: {
    headline: "Your connection is comfortably protected",
    explanation: "Even the latest plausible arrival leaves time to change platforms.",
    delays: [1, 2, 2, 3, 2, 2],
    spreads: [2, 2, 2, 2, 1.5, 1.5],
    freshnessSeconds: 35,
    fog: {
      condition: "Light mist",
      visibilityMeters: 1800,
      observationAgeMinutes: 4,
      intensity: 0.15,
      effect: "Fog is adding very little uncertainty to the arrival estimate.",
    },
    minutesToDeadline: 21,
    minutesToDeparture: 22,
    reason: "No alert sent: the whole uncertainty range sits inside your connection time.",
    recovery: RECOVERY.calm,
  },
  WATCH: {
    headline: "Keep an eye on this connection",
    explanation:
      "The expected arrival still makes it, but the late edge of the range is getting close.",
    delays: [2, 3, 4, 5, 6, 6],
    spreads: [2, 2.5, 3, 3, 3.5, 3.5],
    freshnessSeconds: 50,
    fog: {
      condition: "Patchy fog",
      visibilityMeters: 900,
      observationAgeMinutes: 6,
      intensity: 0.4,
      effect: "Patchy fog is widening the arrival range by a few minutes.",
    },
    minutesToDeadline: 16,
    minutesToDeparture: 22,
    reason: "Quiet heads-up: the late edge of the range has moved within 2 minutes of departure.",
    recovery: RECOVERY.calm,
  },
  WARNING: {
    headline: "Your connection is at real risk",
    explanation:
      "The expected arrival leaves only a few minutes, and the range now crosses the departure time.",
    delays: [3, 4, 6, 7, 9, 9],
    spreads: [2.5, 3, 3.5, 4, 4.5, 4.5],
    freshnessSeconds: 40,
    fog: {
      condition: "Dense fog",
      visibilityMeters: 450,
      observationAgeMinutes: 5,
      intensity: 0.65,
      effect: "Dense fog is slowing the line and stretching the late edge of the range.",
    },
    minutesToDeadline: 9,
    minutesToDeparture: 22,
    reason:
      "Alert sent now because switching to a later train is still possible for 9 more minutes.",
    recovery: RECOVERY.tight,
  },
  CRITICAL: {
    headline: "This connection will very likely be missed",
    explanation: "Almost the whole range falls after the connecting train departs.",
    delays: [4, 6, 8, 10, 12, 13],
    spreads: [3, 3.5, 4, 4, 3.5, 3.5],
    freshnessSeconds: 25,
    fog: {
      condition: "Very dense fog",
      visibilityMeters: 200,
      observationAgeMinutes: 3,
      intensity: 0.9,
      effect: "Very dense fog: trains are running at restricted speed along this stretch.",
    },
    minutesToDeadline: 3,
    minutesToDeparture: 22,
    reason: "Urgent alert: this is the last moment a recovery option can still be secured.",
    recovery: RECOVERY.missed,
  },
  UNCERTAIN: {
    headline: "We cannot be sure yet",
    explanation:
      "The latest update is old and fog is thick, so the range is too wide to call either way.",
    delays: [3, 4, 6, 7, 8, 8],
    spreads: [3, 4, 5, 6, 7, 7.5],
    freshnessSeconds: 560,
    fog: {
      condition: "Very dense fog",
      visibilityMeters: 120,
      observationAgeMinutes: 19,
      intensity: 1,
      effect: "With an old observation and thick fog, the arrival range is the widest it has been.",
    },
    minutesToDeadline: 8,
    minutesToDeparture: 22,
    reason:
      "Honest notice instead of a false alarm: we are telling you we do not know, and what to prepare.",
    recovery: RECOVERY.tight,
  },
  RECOVERED: {
    headline: "Good news — your connection is back on",
    explanation:
      "The train made up time as the fog lifted. The range is inside your connection time again.",
    delays: [5, 8, 10, 9, 6, 4],
    spreads: [3, 4, 4.5, 3.5, 2.5, 1.5],
    freshnessSeconds: 30,
    fog: {
      condition: "Fog lifting",
      visibilityMeters: 700,
      observationAgeMinutes: 4,
      intensity: 0.3,
      effect: "Fog is lifting, so the arrival range has tightened again.",
    },
    minutesToDeadline: 15,
    minutesToDeparture: 22,
    reason: "Recovery notice: the earlier warning no longer applies, so we told you straight away.",
    recovery: RECOVERY.calm,
  },
};

function build(risk: RiskLevel, draft: Draft): JourneySnapshot {
  const points = etaHistory(draft.delays, draft.spreads);
  const latest = points[points.length - 1];
  const delay = latest?.delayMinutes ?? 0;
  const low = Math.round(latest?.lowMinutes ?? 0);
  const high = Math.round(latest?.highMinutes ?? 0);
  return {
    risk,
    headline: draft.headline,
    explanation: draft.explanation,
    journey: { ...JOURNEY, estimatedArrival: clock(JOURNEY.scheduledArrival, delay) },
    eta: {
      points,
      bufferMinutes: BUFFER_MINUTES,
      rangeLabel: `${clock(JOURNEY.scheduledArrival, low)} – ${clock(JOURNEY.scheduledArrival, high)}`,
      freshnessSeconds: draft.freshnessSeconds,
    },
    fog: draft.fog,
    deadline: {
      latestActionTime: clock("18:32", draft.minutesToDeadline),
      minutesToDeadline: draft.minutesToDeadline,
      minutesToDeparture: draft.minutesToDeparture,
      reason: draft.reason,
    },
    recovery: draft.recovery,
  };
}

export const MOCK_SNAPSHOTS: JourneySnapshot[] = (
  Object.entries(DRAFTS) as [RiskLevel, Draft][]
).map(([risk, draft]) => build(risk, draft));
