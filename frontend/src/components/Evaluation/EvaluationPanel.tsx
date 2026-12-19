import type {
  ApproachMetrics,
  EvaluationRunResponse,
} from "../../types/api";
import { formatPercent } from "../Dashboard/formatters";
import { StatusBadge } from "../Dashboard/StatusBadge";

interface EvaluationPanelProps {
  evaluation: EvaluationRunResponse | null;
  loading: boolean;
  error: string | null;
  onRunEvaluation: () => void;
}

function ApproachCard({
  metrics,
  highlight,
}: {
  metrics: ApproachMetrics;
  highlight?: boolean;
}) {
  return (
    <div className={`eval-card ${highlight ? "eval-card-highlight" : ""}`}>
      <div className="eval-card-head">
        <h3>{metrics.approach_name}</h3>
        <span className="muted">{metrics.total_scenarios} scenarios</span>
      </div>
      <dl className="kv-list">
        <dt>False Alert Rate</dt>
        <dd>
          <strong>{formatPercent(metrics.false_alert_rate)}</strong> (
          {metrics.false_alerts}/{metrics.safe_connections})
        </dd>
        <dt>Missed Connection Alert Rate</dt>
        <dd>
          <strong>
            {formatPercent(metrics.missed_connection_alert_rate)}
          </strong>{" "}
          ({metrics.missed_connection_alerts}/{metrics.missed_connections})
        </dd>
        <dt>Avg Alert Lead Time</dt>
        <dd>
          <strong>{metrics.average_alert_lead_time_minutes.toFixed(1)} min</strong>{" "}
          ({metrics.alerted_scenarios_count} alerted)
        </dd>
        <dt>Duplicate Alert Count</dt>
        <dd>
          <strong>{metrics.duplicate_alert_count}</strong>
        </dd>
        <dt>Recovery Recognition Rate</dt>
        <dd>
          <strong>{formatPercent(metrics.recovery_recognition_rate)}</strong> (
          {metrics.recovery_recognized_count}/
          {metrics.recovery_applicable_count})
        </dd>
      </dl>
    </div>
  );
}

function RateComparisonChart({
  fog,
  baseA,
  baseB,
}: {
  fog: ApproachMetrics;
  baseA: ApproachMetrics;
  baseB: ApproachMetrics;
}) {
  const groups = [
    {
      label: "False Alert Rate",
      values: [
        fog.false_alert_rate * 100,
        baseA.false_alert_rate * 100,
        baseB.false_alert_rate * 100,
      ],
    },
    {
      label: "Missed Alert Rate",
      values: [
        fog.missed_connection_alert_rate * 100,
        baseA.missed_connection_alert_rate * 100,
        baseB.missed_connection_alert_rate * 100,
      ],
    },
    {
      label: "Recovery Recog.",
      values: [
        fog.recovery_recognition_rate * 100,
        baseA.recovery_recognition_rate * 100,
        baseB.recovery_recognition_rate * 100,
      ],
    },
  ];

  const colors = ["#38bdf8", "#f59e0b", "#a78bfa"];
  const names = ["Fog Mode", "Baseline A (>10m)", "Baseline B (ETA>Dep)"];

  const width = 680;
  const height = 220;
  const padL = 46;
  const padB = 38;
  const padT = 18;
  const plotH = height - padT - padB;
  const groupW = (width - padL - 20) / groups.length;

  return (
    <div className="chart-container">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="eta-chart"
        role="img"
        aria-label="Evaluation comparison chart"
      >
        {[0, 25, 50, 75, 100].map((pct) => {
          const y = padT + ((100 - pct) / 100) * plotH;
          return (
            <g key={pct}>
              <line
                x1={padL}
                y1={y}
                x2={width - 12}
                y2={y}
                stroke="rgba(148,163,184,0.16)"
              />
              <text
                x={padL - 6}
                y={y + 4}
                textAnchor="end"
                className="chart-label"
              >
                {pct}%
              </text>
            </g>
          );
        })}

        {groups.map((grp, gIdx) => {
          const gx = padL + gIdx * groupW + 24;
          const barW = 30;
          return (
            <g key={grp.label}>
              {grp.values.map((val, vIdx) => {
                const barH = Math.max(2, (val / 100) * plotH);
                const bx = gx + vIdx * (barW + 8);
                const by = padT + plotH - barH;
                return (
                  <g key={names[vIdx]}>
                    <rect
                      x={bx}
                      y={by}
                      width={barW}
                      height={barH}
                      rx={3}
                      fill={colors[vIdx]}
                    />
                    <text
                      x={bx + barW / 2}
                      y={by - 4}
                      textAnchor="middle"
                      className="chart-label"
                    >
                      {val.toFixed(0)}%
                    </text>
                  </g>
                );
              })}
              <text
                x={gx + 48}
                y={height - 12}
                textAnchor="middle"
                className="chart-label"
              >
                {grp.label}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="chart-legend">
        {names.map((name, idx) => (
          <span key={name}>
            <i className="dot" style={{ backgroundColor: colors[idx] }} />{" "}
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function EvaluationPanel({
  evaluation,
  loading,
  error,
  onRunEvaluation,
}: EvaluationPanelProps) {
  return (
    <div className="section-stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Evaluation Dashboard (50 Simulated Scenarios)</h2>
            <p className="muted">
              Compares <strong>Fog Mode</strong> against{" "}
              <strong>Baseline A</strong> (delay &gt; 10 min) and{" "}
              <strong>Baseline B</strong> (ETA &gt; connecting departure) via{" "}
              <code>POST /evaluation/run</code> on identical simulated
              Delhi–Kanpur–Lucknow scenarios.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={onRunEvaluation}
            disabled={loading}
          >
            {loading
              ? "Running 50 Scenarios..."
              : evaluation
              ? "Re-run 50-Scenario Evaluation"
              : "Run 50-Scenario Evaluation"}
          </button>
        </div>

        {error && <div className="alert-banner alert-banner-error">{error}</div>}

        {!evaluation && !loading && (
          <div className="empty-state">
            Click <strong>Run 50-Scenario Evaluation</strong> to execute the
            backend evaluation harness across all 50 simulated scenarios.
          </div>
        )}

        {evaluation && (
          <>
            <div className="eval-grid">
              <ApproachCard metrics={evaluation.fog_mode_metrics} highlight />
              <ApproachCard metrics={evaluation.baseline_a_metrics} />
              <ApproachCard metrics={evaluation.baseline_b_metrics} />
            </div>

            <RateComparisonChart
              fog={evaluation.fog_mode_metrics}
              baseA={evaluation.baseline_a_metrics}
              baseB={evaluation.baseline_b_metrics}
            />

            <div className="caveat-box">
              <strong>Evaluation Notes (50 Simulated Scenarios):</strong>
              <ul className="compact-list">
                {evaluation.summary_comparison.notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>

      {evaluation && (
        <div className="panel">
          <h3>
            Per-Scenario Breakdown ({evaluation.per_scenario_results.length})
          </h3>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Scenario</th>
                  <th>Ground Truth</th>
                  <th>Fog Mode</th>
                  <th>Baseline A (&gt;10m)</th>
                  <th>Baseline B (ETA&gt;Dep)</th>
                </tr>
              </thead>
              <tbody>
                {evaluation.per_scenario_results.map((row) => (
                  <tr key={row.scenario_id}>
                    <td>
                      <strong>{row.scenario_id}</strong>
                    </td>
                    <td>
                      {row.title}
                      <div className="kpi-sub">{row.category}</div>
                    </td>
                    <td>
                      <StatusBadge
                        label={row.connection_missed ? "MISSED" : "MADE"}
                        tone={row.connection_missed ? "critical" : "safe"}
                      />
                    </td>
                    <td>
                      {row.fog_mode.alert_issued
                        ? `Alert (${row.fog_mode.lead_time_minutes?.toFixed(0)}m lead)`
                        : "Quiet"}
                      {row.fog_mode.false_alert && " · False"}
                      {row.fog_mode.missed_alert && " · Missed"}
                      {row.fog_mode.recovery_recognized && " · RECOVERED"}
                    </td>
                    <td>
                      {row.baseline_a.alert_issued
                        ? `Alert (${row.baseline_a.duplicate_alerts} dup)`
                        : "Quiet"}
                      {row.baseline_a.false_alert && " · False"}
                      {row.baseline_a.missed_alert && " · Missed"}
                    </td>
                    <td>
                      {row.baseline_b.alert_issued ? "Alert" : "Quiet"}
                      {row.baseline_b.missed_alert && " · Missed"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
