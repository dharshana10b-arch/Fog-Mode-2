import type { RiskLevel } from "@/types/fogmode";

/** Plain-language verdicts for each backend alert state. The state machine itself is untouched. */
export const VERDICT: Record<RiskLevel, { title: string; body: string; action: string }> = {
  SAFE: {
    title: "You're on track",
    body: "Your connection currently looks safe.",
    action: "Nothing to do right now.",
  },
  WATCH: {
    title: "Keep an eye on it",
    body: "Your connection is being monitored. A delay may affect your journey.",
    action: "We'll tell you if anything changes.",
  },
  WARNING: {
    title: "Connection at risk",
    body: "Your connecting train may be difficult to catch. Please prepare an alternative.",
    action: "Check the backup trains below.",
  },
  CRITICAL: {
    title: "You may miss your connection",
    body: "You are at serious risk of missing your connecting train. Take action now.",
    action: "Pick a backup train below.",
  },
  UNCERTAIN: {
    title: "We're not sure yet",
    body: "We don't have enough recent information to confirm your connection.",
    action: "Keep an alternative in mind.",
  },
  RECOVERED: {
    title: "Back on track",
    body: "Good news! Your connection risk has reduced.",
    action: "No action needed.",
  },
};

export const NEEDS_ACTION: RiskLevel[] = ["WARNING", "CRITICAL", "UNCERTAIN"];
