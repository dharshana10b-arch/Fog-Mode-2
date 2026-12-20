import type { CSSProperties } from "react";

import type { ReservationStatus, RiskLevel } from "@/types/fogmode";

/** Colour token for each connection-risk state. */
export const RISK_TONE: Record<RiskLevel, string> = {
  SAFE: "var(--risk-safe)",
  WATCH: "var(--risk-watch)",
  WARNING: "var(--risk-warning)",
  CRITICAL: "var(--risk-critical)",
  UNCERTAIN: "var(--risk-uncertain)",
  RECOVERED: "var(--risk-recovered)",
};

export const RISK_SUMMARY: Record<RiskLevel, string> = {
  SAFE: "Connection protected",
  WATCH: "Worth watching",
  WARNING: "At real risk",
  CRITICAL: "Likely missed",
  UNCERTAIN: "Not enough certainty",
  RECOVERED: "Back on track",
};

export const STATUS_TONE: Record<ReservationStatus, string> = {
  CONFIRMED: "var(--risk-safe)",
  RAC: "var(--risk-watch)",
  WAITLISTED: "var(--risk-warning)",
  UNAVAILABLE: "var(--risk-critical)",
  UNKNOWN: "var(--risk-uncertain)",
};

/** Exposes a tone to Tailwind classes such as text-(--tone) and bg-(--tone)/15. */
export function toneStyle(tone: string): CSSProperties {
  return { "--tone": tone } as CSSProperties;
}
