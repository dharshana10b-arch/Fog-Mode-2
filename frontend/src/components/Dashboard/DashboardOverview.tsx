import type {
  AlertEvaluationResult,
  AppSectionId,
  HealthStatus,
  JourneyConfig,
  SimulationRunResponse,
} from "../../types/api";
import {
  formatMinutes,
  formatPercent,
  formatUtcTime,
} from "./formatters";
import { alertStateTone, fogTone, StatusBadge, trendTone } from "./StatusBadge";

interface DashboardOverviewProps {
  health: HealthStatus | null;
  healthError: string | null;
  journeyConfig: JourneyConfig;
  simulation: SimulationRunResponse | null;
  currentEvaluation: AlertEvaluationResult | null;
  onNavigate: (section: AppSectionId) => void;
  onQuickStart: () => void;
  runningSimulation: boolean;
}

export function DashboardOverview({
  health,
  healthError,
  journeyConfig,
  simulation,
  currentEvaluation,
  onNavigate,
  onQuickStart,
  runningSimulation,
}: DashboardOverviewProps) {
  const activeJourney = simulation?.journey ?? null;
  const routeFogCount = simulation
    ? simulation.fog_observations.filter(
        (f) => f.route_id === simulation.journey.route_id
      ).length
    : 0;

  return (
    <div className="section-stack">
      <div className="panel hero-panel">
        <div className="hero-header">
          <div>
            <span className="eyebrow">SIMULATED RAILWAY OPERATIONS CONSOLE</span>
            <h2>Fog Mode Connection Protection</h2>
            <p className="muted">
              Decision-deadline-aware connection monitoring along the{" "}
              <strong>Delhi–Kanpur–Lucknow</strong> winter corridor. All train
              schedules, ETA feeds, fog observations, and reservations are
              simulated.
            </p>
          </div>
          <div className="hero-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={onQuickStart}
              disabled={runningSimulation || !!healthError}
            >
              {runningSimulation
                ? "Running Simulation..."
                : simulation
                ? "Re-run Current Monitoring"
                : "Start Monitoring Now"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate("journey")}
            >
              Configure Journey
            </button>
          </div>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <span className="kpi-label">Monitored Journey</span>
            <strong className="kpi-value">
              {journeyConfig.startingStation} →{" "}
              {journeyConfig.interchangeStation} → {journeyConfig.destination}
            </strong>
            <span className="kpi-sub">
              {activeJourney
                ? `${activeJourney.incoming_train_id} → ${activeJourney.connecting_train_id} (${simulation?.scenario_id})`
                : `${journeyConfig.incomingTrainId} → ${journeyConfig.connectingTrainId} (pending start)`}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Alert State &amp; Status</span>
            <div className="kpi-badge-row">
              {currentEvaluation ? (
                <StatusBadge
                  label={currentEvaluation.state}
                  tone={alertStateTone(currentEvaluation.state)}
                />
              ) : (
                <StatusBadge label="NOT STARTED" tone="neutral" />
              )}
              {currentEvaluation && (
                <StatusBadge
                  label={`Trend: ${currentEvaluation.eta_trend}`}
                  tone={trendTone(currentEvaluation.eta_trend)}
                />
              )}
            </div>
            <span className="kpi-sub">
              {currentEvaluation
                ? currentEvaluation.summary
                : "Run a simulation to receive real FastAPI risk evaluations."}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">ETA &amp; Miss-Risk Estimate</span>
            <strong className="kpi-value">
              {currentEvaluation
                ? `${formatUtcTime(currentEvaluation.latest_eta)} · ${formatPercent(
                    currentEvaluation.miss_probability
                  )}`
                : "—"}
            </strong>
            <span className="kpi-sub">
              {currentEvaluation
                ? `Margin: ${formatMinutes(
                    currentEvaluation.scheduled_margin_minutes
                  )} (req ${formatMinutes(
                    currentEvaluation.required_margin_minutes
                  )})`
                : "Heuristic normal-margin estimate computed by backend"}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Decision Deadline</span>
            <strong className="kpi-value">
              {simulation
                ? formatUtcTime(simulation.decision_deadline)
                : "Computed on run"}
            </strong>
            <span className="kpi-sub">
              {currentEvaluation
                ? currentEvaluation.past_decision_deadline
                  ? "Deadline reached/passed — alerts cannot be suppressed"
                  : "Before deadline (lead time active)"
                : `Connecting dep − (${journeyConfig.maxTransferMinutes}m + ${journeyConfig.safetyBufferMinutes}m + ${journeyConfig.passengerActionMinutes}m)`}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Relevant Fog Conditions</span>
            <div className="kpi-badge-row">
              {currentEvaluation ? (
                <StatusBadge
                  label={currentEvaluation.active_fog_severity}
                  tone={fogTone(currentEvaluation.active_fog_severity)}
                />
              ) : (
                <StatusBadge
                  label={
                    journeyConfig.fogSeverityOverride === "SCENARIO_DEFAULT"
                      ? "SCENARIO DEFAULT"
                      : journeyConfig.fogSeverityOverride
                  }
                  tone="neutral"
                />
              )}
            </div>
            <span className="kpi-sub">
              {currentEvaluation
                ? currentEvaluation.fog_applied && currentEvaluation.uncertainty
                  ? `Fog widens ETA σ by ${formatMinutes(
                      currentEvaluation.uncertainty.fog_sigma_minutes
                    )} (${routeFogCount} route obs.)`
                  : "No active fresh route fog widening"
                : "Only fresh, route-relevant fog widens ETA uncertainty"}
            </span>
          </div>

          <div className="kpi-card">
            <span className="kpi-label">Backend API Connection</span>
            <div className="kpi-badge-row">
              {health ? (
                <StatusBadge
                  label={`ONLINE (${health.status.toUpperCase()})`}
                  tone="safe"
                />
              ) : healthError ? (
                <StatusBadge label="OFFLINE" tone="critical" />
              ) : (
                <StatusBadge label="CHECKING" tone="neutral" />
              )}
            </div>
            <span className="kpi-sub">
              {health
                ? `${health.service} · simulated=${String(health.simulated_data)}`
                : healthError ?? "Connecting to FastAPI /health..."}
            </span>
          </div>
        </div>
      </div>

      <div className="panel">
        <h3>Quick Operations Navigation</h3>
        <div className="quick-nav-grid">
          <button
            type="button"
            className="nav-tile"
            onClick={() => onNavigate("journey")}
          >
            <strong>1. Journey Configuration</strong>
            <span>
              Set corridor stations, trains, transfer bounds, safety buffer, and
              action time.
            </span>
          </button>
          <button
            type="button"
            className="nav-tile"
            onClick={() => onNavigate("monitoring")}
          >
            <strong>2. Train Monitoring</strong>
            <span>
              Inspect live simulated ETA timeline, uncertainty cones, fog, and
              replay playback.
            </span>
          </button>
          <button
            type="button"
            className="nav-tile"
            onClick={() => onNavigate("alerts")}
          >
            <strong>3. Alert Centre</strong>
            <span>
              Review SAFE, WATCH, WARNING, CRITICAL, UNCERTAIN, and RECOVERED
              transitions.
            </span>
          </button>
          <button
            type="button"
            className="nav-tile"
            onClick={() => onNavigate("recovery")}
          >
            <strong>4. Passenger Recovery</strong>
            <span>
              Query next three alternative trains with simulated reservation
              status &amp; disclaimer.
            </span>
          </button>
          <button
            type="button"
            className="nav-tile"
            onClick={() => onNavigate("evaluation")}
          >
            <strong>5. Evaluation Dashboard</strong>
            <span>
              Compare Fog Mode vs Baseline A (&gt;10m) and Baseline B (ETA &gt;
              dep) over 50 scenarios.
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
