import { useEffect, useState } from "react";
import { AlertCentrePanel } from "../components/Alerts/AlertCentrePanel";
import { DashboardOverview } from "../components/Dashboard/DashboardOverview";
import { StatusBadge } from "../components/Dashboard/StatusBadge";
import { EvaluationPanel } from "../components/Evaluation/EvaluationPanel";
import { JourneyConfigForm } from "../components/Journey/JourneyConfigForm";
import { MonitoringPanel } from "../components/Monitoring/MonitoringPanel";
import { RecoveryPanel } from "../components/Recovery/RecoveryPanel";
import { useEvaluation } from "../hooks/useEvaluation";
import { useHealth } from "../hooks/useHealth";
import { useRecovery } from "../hooks/useRecovery";
import { useSimulation } from "../hooks/useSimulation";
import type {
  AppSectionId,
  JourneyConfig,
  SimulationRunRequest,
} from "../types/api";

const INITIAL_CONFIG: JourneyConfig = {
  scenarioId: "SCN-002",
  startingStation: "NDLS",
  interchangeStation: "CNB",
  destination: "LKO",
  incomingTrainId: "SIM-12420",
  connectingTrainId: "SIM-14101",
  minTransferMinutes: 10,
  maxTransferMinutes: 20,
  safetyBufferMinutes: 5,
  passengerActionMinutes: 30,
  updateIntervalMinutes: 10,
  seed: 102,
  fogSeverityOverride: "SCENARIO_DEFAULT",
};

const NAV_TABS: Array<{ id: AppSectionId; label: string }> = [
  { id: "dashboard", label: "Dashboard" },
  { id: "journey", label: "Journey Config" },
  { id: "monitoring", label: "Train Monitoring" },
  { id: "alerts", label: "Alert Centre" },
  { id: "recovery", label: "Passenger Recovery" },
  { id: "evaluation", label: "Evaluation (50)" },
];

export function FogModeDashboardPage() {
  const [activeSection, setActiveSection] = useState<AppSectionId>("dashboard");
  const [journeyConfig, setJourneyConfig] =
    useState<JourneyConfig>(INITIAL_CONFIG);

  const { health, error: healthError, refresh: refreshHealth } = useHealth();
  const {
    scenarios,
    scenariosLoading,
    scenariosError,
    reloadScenarios,
    simulation,
    running,
    runError,
    cursorIndex,
    setCursorIndex,
    isPlaying,
    startReplay,
    pauseReplay,
    executeSimulation,
  } = useSimulation();
  const {
    evaluation,
    loading: evalLoading,
    error: evalError,
    executeEvaluation,
  } = useEvaluation();
  const {
    recovery,
    loading: recoveryLoading,
    error: recoveryError,
    loadRecoveryOptions,
  } = useRecovery();

  // Keep initial scenario synchronized with live catalog once loaded
  useEffect(() => {
    if (scenarios.length > 0) {
      const exists = scenarios.some(
        (s) => s.scenario_id === journeyConfig.scenarioId
      );
      if (!exists) {
        const first = scenarios[0];
        setJourneyConfig((prev) => ({
          ...prev,
          scenarioId: first.scenario_id,
          incomingTrainId: first.incoming_train_id,
          connectingTrainId: first.connecting_train_id,
        }));
      }
    }
  }, [scenarios, journeyConfig.scenarioId]);

  const buildSimulationPayload = (cfg: JourneyConfig): SimulationRunRequest => ({
    scenario_id: cfg.scenarioId,
    update_interval_minutes: cfg.updateIntervalMinutes,
    seed: cfg.seed,
    fog_severity_override:
      cfg.fogSeverityOverride === "SCENARIO_DEFAULT"
        ? null
        : cfg.fogSeverityOverride,
    incoming_train_id: cfg.incomingTrainId,
    connecting_train_id: cfg.connectingTrainId,
    min_transfer_minutes: cfg.minTransferMinutes,
    max_transfer_minutes: cfg.maxTransferMinutes,
    safety_buffer_minutes: cfg.safetyBufferMinutes,
    passenger_action_minutes: cfg.passengerActionMinutes,
  });

  const handleStartMonitoring = async (cfg: JourneyConfig) => {
    const result = await executeSimulation(buildSimulationPayload(cfg), true);
    if (result) {
      setActiveSection("monitoring");
    }
  };

  const handleQuickStart = async () => {
    const result = await executeSimulation(
      buildSimulationPayload(journeyConfig),
      true
    );
    if (result) {
      setActiveSection("monitoring");
    }
  };

  const handleOpenRecovery = () => {
    setActiveSection("recovery");
    if (simulation && simulation.evaluations.length > 0) {
      const activeEv =
        simulation.evaluations[
          Math.min(cursorIndex, simulation.evaluations.length - 1)
        ];
      void loadRecoveryOptions({
        current_station: journeyConfig.interchangeStation,
        destination: journeyConfig.destination,
        current_simulated_time: activeEv.evaluation_time,
        original_connecting_train_number:
          simulation.journey.connecting_train_id,
        original_connecting_departure: simulation.journey.connecting_departure,
        estimated_arrival: activeEv.latest_eta,
        min_transfer_minutes: simulation.journey.min_transfer_minutes,
        alert_state: activeEv.state,
        miss_probability: activeEv.miss_probability,
      });
    }
  };

  const currentEvaluation =
    simulation && simulation.evaluations.length > 0
      ? simulation.evaluations[
          Math.min(cursorIndex, simulation.evaluations.length - 1)
        ]
      : null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-mark">FM</div>
            <div>
              <h1>Fog Mode</h1>
              <span className="brand-sub">
                Uncertainty-Aware Railway Connection Protection · Simulated Data
              </span>
            </div>
          </div>
          <div className="topbar-status">
            {health ? (
              <StatusBadge
                label={`API ${health.status.toUpperCase()}`}
                tone="safe"
              />
            ) : (
              <StatusBadge label="API UNREACHABLE" tone="critical" />
            )}
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                void refreshHealth();
                void reloadScenarios();
              }}
            >
              Refresh Connection
            </button>
          </div>
        </div>

        <nav className="nav-tabs" aria-label="Main sections">
          {NAV_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`nav-tab ${
                activeSection === tab.id ? "nav-tab-active" : ""
              }`}
              onClick={() => setActiveSection(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main-content">
        {healthError && (
          <div className="alert-banner alert-banner-error">
            <strong>Backend Connection Error:</strong> {healthError}
          </div>
        )}

        {activeSection === "dashboard" && (
          <DashboardOverview
            health={health}
            healthError={healthError}
            journeyConfig={journeyConfig}
            simulation={simulation}
            currentEvaluation={currentEvaluation}
            onNavigate={setActiveSection}
            onQuickStart={() => void handleQuickStart()}
            runningSimulation={running}
          />
        )}

        {activeSection === "journey" && (
          <JourneyConfigForm
            config={journeyConfig}
            scenarios={scenarios}
            scenariosLoading={scenariosLoading}
            scenariosError={scenariosError}
            running={running}
            onChange={setJourneyConfig}
            onSubmit={(cfg) => void handleStartMonitoring(cfg)}
          />
        )}

        {activeSection === "monitoring" && (
          <MonitoringPanel
            simulation={simulation}
            running={running}
            runError={runError}
            cursorIndex={cursorIndex}
            isPlaying={isPlaying}
            onCursorChange={setCursorIndex}
            onRunSimulation={() =>
              void executeSimulation(buildSimulationPayload(journeyConfig), false)
            }
            onReplay={startReplay}
            onPause={pauseReplay}
            onGoToRecovery={handleOpenRecovery}
          />
        )}

        {activeSection === "alerts" && (
          <AlertCentrePanel simulation={simulation} />
        )}

        {activeSection === "recovery" && (
          <RecoveryPanel
            journeyConfig={journeyConfig}
            simulation={simulation}
            currentEvaluation={currentEvaluation}
            recovery={recovery}
            loading={recoveryLoading}
            error={recoveryError}
            onFetchRecovery={(req) => void loadRecoveryOptions(req)}
          />
        )}

        {activeSection === "evaluation" && (
          <EvaluationPanel
            evaluation={evaluation}
            loading={evalLoading}
            error={evalError}
            onRunEvaluation={() => void executeEvaluation({})}
          />
        )}
      </main>
    </div>
  );
}
