import type { AlertEvaluationResult } from "../../types/api";
import { formatUtcTime } from "../Dashboard/formatters";

interface EtaTimelineChartProps {
  evaluations: AlertEvaluationResult[];
  cursorIndex: number;
  connectingDeparture: string;
  scheduledArrival: string;
  decisionDeadline: string;
}

export function EtaTimelineChart({
  evaluations,
  cursorIndex,
  connectingDeparture,
  scheduledArrival,
  decisionDeadline,
}: EtaTimelineChartProps) {
  if (evaluations.length === 0) {
    return (
      <div className="empty-state">
        No evaluation timeline points available yet.
      </div>
    );
  }

  const width = 760;
  const height = 270;
  const padLeft = 64;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const connDepMs = new Date(connectingDeparture).getTime();
  const schedArrMs = new Date(scheduledArrival).getTime();
  const deadlineMs = new Date(decisionDeadline).getTime();

  const evalTimesMs = evaluations.map((e) =>
    new Date(e.evaluation_time).getTime()
  );
  const tMin = evalTimesMs[0];
  const tMax = Math.max(
    evalTimesMs[evalTimesMs.length - 1],
    tMin + 60_000
  );

  // Collect vertical bounds in minutes relative to scheduledArrival
  const toOffsetMin = (ms: number) => (ms - schedArrMs) / 60_000;
  const depOffset = toOffsetMin(connDepMs);

  const offsets: number[] = [0, depOffset];
  evaluations.forEach((ev) => {
    if (ev.latest_eta) {
      const etaMin = toOffsetMin(new Date(ev.latest_eta).getTime());
      const sigma = ev.uncertainty?.eta_sigma_minutes ?? 0;
      offsets.push(etaMin - 2 * sigma, etaMin + 2 * sigma);
    }
  });

  const yMin = Math.floor(Math.min(...offsets) - 6);
  const yMax = Math.ceil(Math.max(...offsets) + 6);
  const ySpan = Math.max(10, yMax - yMin);

  const xScale = (ms: number) =>
    padLeft + ((ms - tMin) / (tMax - tMin)) * plotW;
  const yScale = (offsetMin: number) =>
    padTop + ((yMax - offsetMin) / ySpan) * plotH;

  const visibleSlice = evaluations.slice(0, cursorIndex + 1);
  const etaPoints = visibleSlice.filter((e) => e.latest_eta !== null);

  const linePath = etaPoints
    .map((e, idx) => {
      const x = xScale(new Date(e.evaluation_time).getTime());
      const y = yScale(toOffsetMin(new Date(e.latest_eta!).getTime()));
      return `${idx === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  const upperPoints = etaPoints.map((e) => {
    const x = xScale(new Date(e.evaluation_time).getTime());
    const etaMin = toOffsetMin(new Date(e.latest_eta!).getTime());
    const sigma = e.uncertainty?.eta_sigma_minutes ?? 0;
    return `${x.toFixed(1)},${yScale(etaMin + 2 * sigma).toFixed(1)}`;
  });
  const lowerPoints = [...etaPoints].reverse().map((e) => {
    const x = xScale(new Date(e.evaluation_time).getTime());
    const etaMin = toOffsetMin(new Date(e.latest_eta!).getTime());
    const sigma = e.uncertainty?.eta_sigma_minutes ?? 0;
    return `${x.toFixed(1)},${yScale(etaMin - 2 * sigma).toFixed(1)}`;
  });
  const bandPolygon =
    etaPoints.length >= 2
      ? [...upperPoints, ...lowerPoints].join(" ")
      : "";

  const depY = yScale(depOffset);
  const schedY = yScale(0);
  const showDeadline = deadlineMs >= tMin && deadlineMs <= tMax;
  const deadlineX = xScale(deadlineMs);
  const activeEv = evaluations[cursorIndex];
  const cursorX = xScale(new Date(activeEv.evaluation_time).getTime());

  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];

  return (
    <div className="chart-container">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="eta-chart"
        role="img"
        aria-label="ETA and uncertainty timeline"
      >
        {yTicks.map((tick) => {
          const y = yScale(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="rgba(148,163,184,0.16)"
                strokeDasharray="3 3"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                className="chart-label"
              >
                {tick >= 0 ? `+${tick}m` : `${tick}m`}
              </text>
            </g>
          );
        })}

        {/* Scheduled Arrival Reference */}
        <line
          x1={padLeft}
          y1={schedY}
          x2={width - padRight}
          y2={schedY}
          stroke="#64748b"
          strokeDasharray="4 4"
        />
        <text x={padLeft + 6} y={schedY - 5} className="chart-ref-muted">
          Scheduled Arrival ({formatUtcTime(scheduledArrival)})
        </text>

        {/* Connecting Train Departure Reference */}
        <line
          x1={padLeft}
          y1={depY}
          x2={width - padRight}
          y2={depY}
          stroke="#f87171"
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
        <text x={padLeft + 6} y={depY - 6} className="chart-ref-danger">
          Connecting Departure ({formatUtcTime(connectingDeparture)})
        </text>

        {/* Decision Deadline Vertical Marker */}
        {showDeadline && (
          <g>
            <line
              x1={deadlineX}
              y1={padTop}
              x2={deadlineX}
              y2={height - padBottom}
              stroke="#f59e0b"
              strokeWidth={1.5}
              strokeDasharray="5 3"
            />
            <text
              x={deadlineX + 5}
              y={padTop + 12}
              className="chart-ref-warn"
            >
              Deadline {formatUtcTime(decisionDeadline)}
            </text>
          </g>
        )}

        {/* Uncertainty Band (±2σ) */}
        {bandPolygon && (
          <polygon
            points={bandPolygon}
            fill="rgba(56, 189, 248, 0.18)"
            stroke="none"
          />
        )}

        {/* ETA Line */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        )}

        {/* ETA Points */}
        {etaPoints.map((ev) => {
          const x = xScale(new Date(ev.evaluation_time).getTime());
          const y = yScale(toOffsetMin(new Date(ev.latest_eta!).getTime()));
          return (
            <circle
              key={ev.evaluation_time}
              cx={x}
              cy={y}
              r={ev.evaluation_time === activeEv.evaluation_time ? 5.5 : 3.5}
              fill={
                ev.state === "CRITICAL"
                  ? "#ef4444"
                  : ev.state === "WARNING"
                  ? "#f59e0b"
                  : ev.state === "RECOVERED"
                  ? "#2dd4bf"
                  : "#38bdf8"
              }
              stroke="#0b1628"
              strokeWidth={1.5}
            />
          );
        })}

        {/* Current Replay Cursor */}
        <line
          x1={cursorX}
          y1={padTop}
          x2={cursorX}
          y2={height - padBottom}
          stroke="rgba(226, 232, 240, 0.45)"
          strokeWidth={1}
        />

        {/* X Axis Ticks */}
        <text x={padLeft} y={height - 10} className="chart-label">
          {formatUtcTime(evaluations[0].evaluation_time)}
        </text>
        <text
          x={width - padRight}
          y={height - 10}
          textAnchor="end"
          className="chart-label"
        >
          {formatUtcTime(evaluations[evaluations.length - 1].evaluation_time)}
        </text>
      </svg>
      <div className="chart-legend">
        <span>
          <i className="dot dot-eta" /> Predicted ETA
        </span>
        <span>
          <i className="dot dot-band" /> ±2σ ETA Uncertainty Band
        </span>
        <span>
          <i className="dot dot-deadline" /> Decision Deadline
        </span>
        <span>
          <i className="dot dot-dep" /> Connecting Departure
        </span>
      </div>
    </div>
  );
}
