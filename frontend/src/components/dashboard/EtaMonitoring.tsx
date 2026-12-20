import { Activity } from "lucide-react";

import type { JourneySnapshot } from "@/types/fogmode";

import { Panel, Stat } from "./Panel";

const W = 560;
const H = 220;
const PAD = { left: 34, right: 14, top: 16, bottom: 30 };

function freshness(seconds: number | null) {
  if (seconds === null) return "No update received";
  if (seconds < 60) return `Updated ${seconds} s ago`;
  return `Updated ${Math.round(seconds / 60)} min ago`;
}

export function EtaMonitoring({ snapshot, tone }: { snapshot: JourneySnapshot; tone: string }) {
  const { points, bufferMinutes, rangeLabel, freshnessSeconds } = snapshot.eta;
  const stale = snapshot.eta.stale ?? (freshnessSeconds !== null && freshnessSeconds > 300);
  const maxY = Math.max(bufferMinutes + 4, ...points.map((p) => p.highMinutes)) + 2;
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * innerW : 0);
  // Early running (a negative delay) is drawn on the baseline.
  const y = (minutes: number) => PAD.top + (1 - Math.max(0, minutes) / maxY) * innerH;

  const line = points.map((p, i) => `${x(i)},${y(p.delayMinutes)}`).join(" ");
  const band = [
    ...points.map((p, i) => `${x(i)},${y(p.highMinutes)}`),
    ...points.map((p, i) => `${x(i)},${y(p.lowMinutes)}`).reverse(),
  ].join(" ");
  const last = points[points.length - 1];
  const delay = last ? `${last.delayMinutes >= 0 ? "+" : ""}${last.delayMinutes} min` : "—";

  return (
    <Panel
      title="ETA Monitoring"
      icon={Activity}
      className="lg:col-span-7"
      aside={
        <span
          className={
            stale
              ? "border border-risk-uncertain/60 rounded-full px-2.5 py-1 text-xs text-risk-uncertain"
              : "border border-border rounded-full px-2.5 py-1 text-xs text-muted-foreground"
          }
        >
          {freshness(freshnessSeconds)}
          {stale ? " · stale" : ""}
        </span>
      }
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Expected arrival" value={snapshot.journey.estimatedArrival ?? "—"} />
        <Stat label="Uncertainty range" value={rangeLabel} />
        <Stat label="Expected delay" value={delay} hint="Against the timetable" />
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-4 w-full"
        role="img"
        aria-label={
          last
            ? `Predicted delay over time. Latest prediction: ${last.delayMinutes} minutes late, range ${rangeLabel}.`
            : "Predicted delay over time. No prediction is available yet."
        }
      >
        {[0, Math.round(maxY / 2)].map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="var(--border)"
              strokeWidth="1"
            />
            <text
              x={PAD.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              fontSize="11"
              fill="var(--muted-foreground)"
            >
              +{tick}
            </text>
          </g>
        ))}
        {/* The moment the connecting train leaves */}
        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(bufferMinutes)}
          y2={y(bufferMinutes)}
          stroke="var(--highlight)"
          strokeWidth="2"
          strokeDasharray="6 5"
        />
        <text
          x={W - PAD.right}
          y={y(bufferMinutes) - 6}
          textAnchor="end"
          fontSize="11"
          fill="var(--highlight)"
        >
          Connection departs (+{bufferMinutes} min)
        </text>

        <polygon points={band} fill={tone} opacity="0.22" />
        <polyline points={line} fill="none" stroke={tone} strokeWidth="3" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={p.at}>
            <rect x={x(i) - 4} y={y(p.delayMinutes) - 4} width="8" height="8" fill={tone} />
            <text
              x={x(i)}
              y={H - 8}
              textAnchor="middle"
              fontSize="11"
              fill="var(--muted-foreground)"
            >
              {p.at}
            </text>
          </g>
        ))}
      </svg>
      {points.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No ETA update has arrived yet, so there is no prediction to draw.
        </p>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        The line is the expected delay at each update; the shaded band is how far it could plausibly
        swing.
      </p>
    </Panel>
  );
}
