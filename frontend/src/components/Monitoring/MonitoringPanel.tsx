import type {
  AlertEvaluationResult,
  SimulationRunResponse,
} from "../../types/api";
import {
  formatMinutes,
  formatPercent,
  formatUtcTime,
} from "../Dashboard/formatters";
import {
  alertStateTone,
  fogTone,
  StatusBadge,
  trendTone,
} from "../Dashboard/StatusBadge";
import { EtaTimelineChart } from "./EtaTimelineChart";

interface MonitoringPanelProps {
  simulation: SimulationRunResponse | null;
  running: boolean;
  runError: string | null;
  cursorIndex: number;
  isPlaying: boolean;
  onCursorChange: (idx: number) => void;
  onRunSimulation: () => void;
  onReplay: () => void;
  onPause: () => void;
  onGoToRecovery: () => void;
}

export function MonitoringPanel({
  simulation,
  running,
  runError,
  cursorIndex,
  isPlaying,
  onCursorChange,
  onRunSimulation,
  onReplay,
  onPause,
  onGoToRecovery,
}: MonitoringPanelProps) {
  const activeEv: AlertEvaluationResult | null =
    simulation && simulation.evaluations.length > 0
      ? simulation.evaluations[
          Math.min(cursorIndex, simulation.evaluations.length - 1)
        ]
      : null;

  return (
    <div className="section-stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Train Monitoring &amp; ETA Uncertainty</h2>
            <p className="muted">
              Live simulated timeline returned by{" "}
              <code>POST /simulation/run</code>. Watch ETA updates, uncertainty
              widening from staleness or winter fog, and decision-deadline state
              changes.
            </p>
          </div>
          <div className="button-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRunSimulation}
              disabled={running}
            >
              {running ? "Running..." : "Start Simulation"}
            </button>
            {simulation && (
              <>
                {isPlaying ? (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onPause}
                  >
                    Pause Replay
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={onReplay}
                  >
                    Replay Timeline
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {runError && (
          <div className="alert-banner alert-banner-error">{runError}</div>
        )}

        {!simulation && !running && (
          <div className="empty-state">
            No simulation loaded yet. Click <strong>Start Simulation</strong>{" "}
            above or configure parameters in Journey Configuration.
          </div>
        )}

        {simulation && activeEv && (
          <>
            <div className="scrubber-bar">
              <label htmlFor="timeline-scrubber">
                Evaluation Tick:{" "}
                <strong>{formatUtcTime(activeEv.evaluation_time)}</strong> (
                {cursorIndex + 1} / {simulation.evaluations.length})
              </label>
              <input
                id="timeline-scrubber"
                type="range"
                min={0}
                max={Math.max(0, simulation.evaluations.length - 1)}
                value={cursorIndex}
                onChange={(e) => onCursorChange(Number(e.target.value))}
              />
            </div>

            <EtaTimelineChart
              evaluations={simulation.evaluations}
              cursorIndex={cursorIndex}
              connectingDeparture={simulation.journey.connecting_departure}
              scheduledArrival={simulation.journey.scheduled_arrival}
              decisionDeadline={simulation.decision_deadline}
            />

            <div className="metrics-strip">
              <div className="metric-box">
                <span className="kpi-label">Alert State</span>
                <div className="kpi-badge-row">
                  <StatusBadge
                    label={activeEv.state}
                    tone={alertStateTone(activeEv.state)}
                  />
                  <StatusBadge
                    label={activeEv.eta_trend}
                    tone={trendTone(activeEv.eta_trend)}
                  />
                </div>
              </div>
              <div className="metric-box">
                <span className="kpi-label">Latest ETA (Age)</span>
                <strong>{formatUtcTime(activeEv.latest_eta)}</strong>
                <span className="kpi-sub">
                  {activeEv.last_update_age_minutes !== null
                    ? `${activeEv.last_update_age_minutes.toFixed(1)} min old${
                        activeEv.is_stale ? " (STALE)" : " (fresh)"
                      }`
                    : "No ETA updates available"}
                </span>
              </div>
              <div className="metric-box">
                <span className="kpi-label">Heuristic Miss Risk</span>
                <strong>{formatPercent(activeEv.miss_probability)}</strong>
                <span className="kpi-sub">
                  Margin {formatMinutes(activeEv.scheduled_margin_minutes)} vs
                  req {formatMinutes(activeEv.required_margin_minutes)}
                </span>
              </div>
              <div className="metric-box">
                <span className="kpi-label">Decision Deadline</span>
                <strong>{formatUtcTime(simulation.decision_deadline)}</strong>
                <span className="kpi-sub">
                  {activeEv.past_decision_deadline
                    ? "At/past deadline"
                    : "Ahead of deadline"}
                </span>
              </div>
            </div>

            {(activeEv.state === "CRITICAL" ||
              activeEv.state === "WARNING" ||
              simulation.ground_truth.connection_missed) && (
              <div className="inline-cta">
                <span>
                  High connection risk or missed link detected. Check next three
                  alternative services:
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onGoToRecovery}
                >
                  Open Passenger Recovery
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {simulation && activeEv && (
        <div className="two-col-grid">
          <div className="panel">
            <h3>Uncertainty Breakdown (Minutes σ)</h3>
            {activeEv.uncertainty ? (
              <dl className="kv-list">
                <dt>Base ETA σ</dt>
                <dd>{formatMinutes(activeEv.uncertainty.base_sigma_minutes)}</dd>
                <dt>Forecast Horizon σ</dt>
                <dd>
                  {formatMinutes(activeEv.uncertainty.horizon_sigma_minutes)}
                </dd>
                <dt>Stale Update σ</dt>
                <dd>
                  {formatMinutes(activeEv.uncertainty.stale_sigma_minutes)}
                </dd>
                <dt>Fresh Route Fog σ</dt>
                <dd>{formatMinutes(activeEv.uncertainty.fog_sigma_minutes)}</dd>
                <dt>Combined ETA σ</dt>
                <dd>
                  <strong>
                    {formatMinutes(activeEv.uncertainty.eta_sigma_minutes)}
                  </strong>
                </dd>
                <dt>Transfer Variability σ</dt>
                <dd>
                  {formatMinutes(activeEv.uncertainty.transfer_sigma_minutes)}
                </dd>
                <dt>Total Margin σ</dt>
                <dd>
                  <strong>
                    {formatMinutes(activeEv.uncertainty.total_sigma_minutes)}
                  </strong>
                </dd>
              </dl>
            ) : (
              <p className="muted">
                Uncertainty cannot be calculated because no valid ETA updates
                have been received up to this tick.
              </p>
            )}
          </div>

          <div className="panel">
            <h3>Fog Observations &amp; Route Relevance</h3>
            <div className="kpi-badge-row" style={{ marginBottom: "0.75rem" }}>
              <StatusBadge
                label={`Active Route Fog: ${activeEv.active_fog_severity}`}
                tone={fogTone(activeEv.active_fog_severity)}
              />
              <span className="kpi-sub">
                {activeEv.fog_applied
                  ? "Widening ETA uncertainty only (no fixed delay added)"
                  : "No active fog widening at this tick"}
              </span>
            </div>
            {simulation.fog_observations.length === 0 ? (
              <p className="muted">
                No fog observations recorded for this scenario.
              </p>
            ) : (
              <ul className="compact-list">
                {simulation.fog_observations.map((obs, idx) => {
                  const sameRoute = obs.route_id === simulation.journey.route_id;
                  return (
                    <li key={`${obs.observation_id ?? idx}-${obs.observed_at}`}>
                      <StatusBadge
                        label={obs.severity}
                        tone={fogTone(obs.severity)}
                      />{" "}
                      <strong>{obs.route_id}</strong>{" "}
                      {obs.section_id ? `(${obs.section_id})` : ""} at{" "}
                      {formatUtcTime(obs.observed_at)} —{" "}
                      {sameRoute ? "Matches route" : "Unrelated route (ignored)"}
                      {obs.visibility_meters !== null &&
                        obs.visibility_meters !== undefined &&
                        ` · Vis ${obs.visibility_meters}m`}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {simulation && (
        <div className="panel">
          <h3>Simulated ETA Updates ({simulation.eta_updates.length})</h3>
          {simulation.eta_updates.length === 0 ? (
            <p className="muted">
              Zero ETA updates emitted (simulated telemetry offline — engine
              outputs UNCERTAIN).
            </p>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Observed At</th>
                    <th>Predicted ETA</th>
                    <th>Delay vs Scheduled</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {simulation.eta_updates.map((u) => {
                    const delayMin =
                      (new Date(u.eta).getTime() -
                        new Date(simulation.journey.scheduled_arrival).getTime()) /
                      60_000;
                    return (
                      <tr key={u.observed_at}>
                        <td>{formatUtcTime(u.observed_at)}</td>
                        <td>{formatUtcTime(u.eta)}</td>
                        <td>
                          {delayMin >= 0
                            ? `+${delayMin.toFixed(1)} min`
                            : `${delayMin.toFixed(1)} min`}
                        </td>
                        <td>{u.source}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
