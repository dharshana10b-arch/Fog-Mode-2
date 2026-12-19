import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import type {
  FogSeverity,
  JourneyConfig,
  ScenarioSummary,
} from "../../types/api";

interface JourneyConfigFormProps {
  config: JourneyConfig;
  scenarios: ScenarioSummary[];
  scenariosLoading: boolean;
  scenariosError: string | null;
  running: boolean;
  onChange: (next: JourneyConfig) => void;
  onSubmit: (config: JourneyConfig) => void;
}

const STATIONS = [
  { code: "NDLS", label: "NDLS — New Delhi (Simulated)" },
  { code: "GZB", label: "GZB — Ghaziabad Jn (Simulated)" },
  { code: "ALJN", label: "ALJN — Aligarh Jn (Simulated)" },
  { code: "CNB", label: "CNB — Kanpur Central (Simulated)" },
  { code: "LKO", label: "LKO — Lucknow Charbagh (Simulated)" },
  { code: "PRYJ", label: "PRYJ — Prayagraj Jn (Simulated)" },
  { code: "GKP", label: "GKP — Gorakhpur Jn (Simulated)" },
];

const INCOMING_TRAINS = [
  { id: "SIM-12004", label: "SIM-12004 — Simulated Lucknow Swarna Shatabdi" },
  { id: "SIM-12420", label: "SIM-12420 — Simulated Gomti Express" },
  { id: "SIM-12556", label: "SIM-12556 — Simulated Gorakhdham Superfast" },
  { id: "SIM-22418", label: "SIM-22418 — Simulated Mahamana Express" },
];

const CONNECTING_TRAINS = [
  {
    id: "SIM-12180",
    label: "SIM-12180 — Simulated Kanpur-Lucknow Intercity (CNB → LKO)",
    interchange: "CNB",
    destination: "LKO",
  },
  {
    id: "SIM-14101",
    label: "SIM-14101 — Simulated Kanpur-Prayagraj Express (CNB → PRYJ)",
    interchange: "CNB",
    destination: "PRYJ",
  },
  {
    id: "SIM-15068",
    label: "SIM-15068 — Simulated Lucknow-Gorakhpur Link (LKO → GKP)",
    interchange: "LKO",
    destination: "GKP",
  },
];

export function JourneyConfigForm({
  config,
  scenarios,
  scenariosLoading,
  scenariosError,
  running,
  onChange,
  onSubmit,
}: JourneyConfigFormProps) {
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedScenario = useMemo(
    () => scenarios.find((s) => s.scenario_id === config.scenarioId) ?? null,
    [scenarios, config.scenarioId]
  );

  const handleScenarioPick = (scenarioId: string) => {
    const found = scenarios.find((s) => s.scenario_id === scenarioId);
    if (!found) {
      onChange({ ...config, scenarioId });
      return;
    }
    const matchingConn = CONNECTING_TRAINS.find(
      (c) => c.id === found.connecting_train_id
    );
    onChange({
      ...config,
      scenarioId,
      incomingTrainId: found.incoming_train_id,
      connectingTrainId: found.connecting_train_id,
      interchangeStation: matchingConn?.interchange ?? config.interchangeStation,
      destination: matchingConn?.destination ?? config.destination,
    });
  };

  const handleConnectingTrainPick = (connectingTrainId: string) => {
    const conn = CONNECTING_TRAINS.find((c) => c.id === connectingTrainId);
    onChange({
      ...config,
      connectingTrainId,
      interchangeStation: conn?.interchange ?? config.interchangeStation,
      destination: conn?.destination ?? config.destination,
    });
  };

  const validateAndSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!config.scenarioId) {
      setValidationError("Please select a simulated scenario.");
      return;
    }
    if (config.startingStation === config.interchangeStation) {
      setValidationError(
        "Starting station and interchange station must be different."
      );
      return;
    }
    if (config.interchangeStation === config.destination) {
      setValidationError("Interchange station and destination must be different.");
      return;
    }
    if (config.minTransferMinutes < 0 || config.maxTransferMinutes < 0) {
      setValidationError("Transfer times cannot be negative.");
      return;
    }
    if (config.maxTransferMinutes < config.minTransferMinutes) {
      setValidationError(
        "Maximum transfer time must be greater than or equal to minimum transfer time."
      );
      return;
    }
    if (config.safetyBufferMinutes < 0 || config.passengerActionMinutes < 0) {
      setValidationError(
        "Safety buffer and passenger action time cannot be negative."
      );
      return;
    }
    if (
      config.updateIntervalMinutes < 1 ||
      config.updateIntervalMinutes > 120
    ) {
      setValidationError("Update interval must be between 1 and 120 minutes.");
      return;
    }

    setValidationError(null);
    onSubmit(config);
  };

  const leadMinutes =
    config.maxTransferMinutes +
    config.safetyBufferMinutes +
    config.passengerActionMinutes;

  return (
    <form className="panel form-panel" onSubmit={validateAndSubmit}>
      <div className="panel-header">
        <div>
          <h2>Journey &amp; Decision-Deadline Configuration</h2>
          <p className="muted">
            Configure simulated corridor stations, train pair, transfer bounds,
            and passenger lead times. Parameters are sent directly to{" "}
            <code>POST /simulation/run</code>.
          </p>
        </div>
        <span className="pill-sim">Simulated Inputs</span>
      </div>

      {scenariosError && (
        <div className="alert-banner alert-banner-error">{scenariosError}</div>
      )}
      {validationError && (
        <div className="alert-banner alert-banner-error">{validationError}</div>
      )}

      <div className="form-grid">
        <label className="field field-wide">
          <span>Simulated Scenario Template (50 Delhi–Kanpur–Lucknow cases)</span>
          <select
            value={config.scenarioId}
            disabled={scenariosLoading || scenarios.length === 0}
            onChange={(e) => handleScenarioPick(e.target.value)}
          >
            {scenarios.length === 0 && (
              <option value="">
                {scenariosLoading
                  ? "Loading scenarios from backend..."
                  : "No scenarios available"}
              </option>
            )}
            {scenarios.map((s) => (
              <option key={s.scenario_id} value={s.scenario_id}>
                {s.scenario_id} — {s.title} [{s.pattern}]
              </option>
            ))}
          </select>
          {selectedScenario && (
            <small className="field-hint">{selectedScenario.description}</small>
          )}
        </label>

        <label className="field">
          <span>Starting Station</span>
          <select
            value={config.startingStation}
            onChange={(e) =>
              onChange({ ...config, startingStation: e.target.value })
            }
          >
            {STATIONS.slice(0, 3).map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Interchange Station</span>
          <select
            value={config.interchangeStation}
            onChange={(e) =>
              onChange({ ...config, interchangeStation: e.target.value })
            }
          >
            {STATIONS.slice(3, 5).map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Destination Station</span>
          <select
            value={config.destination}
            onChange={(e) =>
              onChange({ ...config, destination: e.target.value })
            }
          >
            {STATIONS.slice(4).map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Incoming Train</span>
          <select
            value={config.incomingTrainId}
            onChange={(e) =>
              onChange({ ...config, incomingTrainId: e.target.value })
            }
          >
            {INCOMING_TRAINS.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Connecting Train</span>
          <select
            value={config.connectingTrainId}
            onChange={(e) => handleConnectingTrainPick(e.target.value)}
          >
            {CONNECTING_TRAINS.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.label}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Fog Condition Override</span>
          <select
            value={config.fogSeverityOverride}
            onChange={(e) =>
              onChange({
                ...config,
                fogSeverityOverride: e.target.value as
                  | FogSeverity
                  | "SCENARIO_DEFAULT",
              })
            }
          >
            <option value="SCENARIO_DEFAULT">Use Scenario Observations</option>
            <option value="NONE">NONE (Clear visibility)</option>
            <option value="LIGHT">LIGHT (Minor uncertainty widening)</option>
            <option value="MODERATE">MODERATE (+6m ETA σ)</option>
            <option value="DENSE">DENSE (+12m ETA σ)</option>
          </select>
        </label>

        <label className="field">
          <span>Min Transfer Time (min)</span>
          <input
            type="number"
            min={0}
            max={120}
            step={1}
            value={config.minTransferMinutes}
            onChange={(e) =>
              onChange({
                ...config,
                minTransferMinutes: Number(e.target.value),
              })
            }
          />
        </label>

        <label className="field">
          <span>Max Transfer Time (min)</span>
          <input
            type="number"
            min={0}
            max={120}
            step={1}
            value={config.maxTransferMinutes}
            onChange={(e) =>
              onChange({
                ...config,
                maxTransferMinutes: Number(e.target.value),
              })
            }
          />
        </label>

        <label className="field">
          <span>Safety Buffer (min)</span>
          <input
            type="number"
            min={0}
            max={60}
            step={1}
            value={config.safetyBufferMinutes}
            onChange={(e) =>
              onChange({
                ...config,
                safetyBufferMinutes: Number(e.target.value),
              })
            }
          />
        </label>

        <label className="field">
          <span>Passenger Action Time (min)</span>
          <input
            type="number"
            min={0}
            max={180}
            step={5}
            value={config.passengerActionMinutes}
            onChange={(e) =>
              onChange({
                ...config,
                passengerActionMinutes: Number(e.target.value),
              })
            }
          />
        </label>

        <label className="field">
          <span>Update Interval (min)</span>
          <input
            type="number"
            min={1}
            max={60}
            step={1}
            value={config.updateIntervalMinutes}
            onChange={(e) =>
              onChange({
                ...config,
                updateIntervalMinutes: Number(e.target.value),
              })
            }
          />
        </label>

        <label className="field">
          <span>Simulation Seed</span>
          <input
            type="number"
            step={1}
            value={config.seed}
            onChange={(e) =>
              onChange({ ...config, seed: Number(e.target.value) })
            }
          />
        </label>
      </div>

      <div className="form-footer">
        <div className="deadline-formula-box">
          <strong>Decision Deadline Lead:</strong> {leadMinutes} minutes before
          connecting departure ({config.maxTransferMinutes}m max transfer +{" "}
          {config.safetyBufferMinutes}m safety buffer +{" "}
          {config.passengerActionMinutes}m passenger action).
        </div>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={running || !config.scenarioId}
        >
          {running ? "Starting Simulation..." : "Start Train Monitoring"}
        </button>
      </div>
    </form>
  );
}
