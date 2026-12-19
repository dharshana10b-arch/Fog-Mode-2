import type {
  AlertState,
  ETATrend,
  FogSeverity,
  RecoveryStatus,
  ReservationStatus,
} from "../../types/api";

interface BadgeProps {
  label: string;
  tone:
    | "safe"
    | "watch"
    | "warning"
    | "critical"
    | "uncertain"
    | "recovered"
    | "neutral";
}

export function StatusBadge({ label, tone }: BadgeProps) {
  return <span className={`badge badge-${tone}`}>{label}</span>;
}

export function alertStateTone(state: AlertState): BadgeProps["tone"] {
  switch (state) {
    case "SAFE":
      return "safe";
    case "WATCH":
      return "watch";
    case "WARNING":
      return "warning";
    case "CRITICAL":
      return "critical";
    case "UNCERTAIN":
      return "uncertain";
    case "RECOVERED":
      return "recovered";
  }
}

export function reservationStatusTone(
  status: ReservationStatus
): BadgeProps["tone"] {
  switch (status) {
    case "CONFIRMED":
      return "safe";
    case "RAC":
      return "watch";
    case "WAITLISTED":
      return "warning";
    case "UNAVAILABLE":
      return "critical";
    case "UNKNOWN":
      return "uncertain";
  }
}

export function fogTone(severity: FogSeverity): BadgeProps["tone"] {
  switch (severity) {
    case "NONE":
      return "safe";
    case "LIGHT":
      return "watch";
    case "MODERATE":
      return "warning";
    case "DENSE":
      return "critical";
  }
}

export function trendTone(trend: ETATrend): BadgeProps["tone"] {
  switch (trend) {
    case "RECOVERING":
      return "recovered";
    case "WORSENING":
      return "warning";
    case "STABLE":
      return "safe";
    case "UNKNOWN":
      return "uncertain";
  }
}

export function recoveryTone(status: RecoveryStatus): BadgeProps["tone"] {
  switch (status) {
    case "ACTIVATED":
      return "warning";
    case "NOT_NEEDED":
      return "safe";
    case "NO_ALTERNATIVES":
      return "critical";
  }
}
