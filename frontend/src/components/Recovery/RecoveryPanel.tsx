import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type {
  AlertEvaluationResult,
  JourneyConfig,
  RecoveryOptionsRequest,
  RecoveryOptionsResponse,
  SimulationRunResponse,
} from "../../types/api";
import { formatUtcTime } from "../Dashboard/formatters";
import {
  alertStateTone,
  recoveryTone,
  reservationStatusTone,
  StatusBadge,
} from "../Dashboard/StatusBadge";

interface RecoveryPanelProps {
  journeyConfig: JourneyConfig;
  simulation: SimulationRunResponse | null;
  currentEvaluation: AlertEvaluationResult | null;
  recovery: RecoveryOptionsResponse | null;
  loading: boolean;
  error: string | null;
  onFetchRecovery: (req: RecoveryOptionsRequest) => void;
}

const DEFAULT_BOOKING_DISCLAIMER =
  "Alternative reserved train services generally require a separate valid booking or an authorised railway arrangement. Your original ticket does not automatically permit travel on another reserved train.";

export function RecoveryPanel({
  journeyConfig,
  simulation,
  currentEvaluation,
  recovery,
  loading,
  error,
  onFetchRecovery,
}: RecoveryPanelProps) {
  const [station, setStation] = useState<string>(
    journeyConfig.interchangeStation
  );
  const [destination, setDestination] = useState<string>(
    journeyConfig.destination
  );
  const [trainNo, setTrainNo] = useState<string>(
    simulation?.journey.connecting_train_id ?? journeyConfig.connectingTrainId
  );
  const [simTime, setSimTime] = useState<string>("2026-12-18T12:10:00Z");

  useEffect(() => {
    setStation(journeyConfig.interchangeStation);
    setDestination(journeyConfig.destination);
    setTrainNo(
      simulation?.journey.connecting_train_id ?? journeyConfig.connectingTrainId
    );
    if (currentEvaluation) {
      setSimTime(currentEvaluation.evaluation_time);
    }
  }, [
    journeyConfig.interchangeStation,
    journeyConfig.destination,
    journeyConfig.connectingTrainId,
    simulation,
    currentEvaluation,
  ]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onFetchRecovery({
      current_station: station,
      destination,
      current_simulated_time: simTime,
      original_connecting_train_number: trainNo,
      original_connecting_departure:
        simulation?.journey.connecting_departure ?? null,
      estimated_arrival: currentEvaluation?.latest_eta ?? null,
      min_transfer_minutes:
        simulation?.journey.min_transfer_minutes ??
        journeyConfig.minTransferMinutes,
      alert_state: currentEvaluation?.state ?? null,
      miss_probability: currentEvaluation?.miss_probability ?? null,
    });
  };

  const handlePostDepartureCheck = () => {
    const depIso = simulation?.journey.connecting_departure;
    let checkIso = "2026-12-18T12:10:00Z";
    if (depIso) {
      const d = new Date(new Date(depIso).getTime() + 10 * 60_000);
      checkIso = d.toISOString();
    }
    setSimTime(checkIso);
    onFetchRecovery({
      current_station: station,
      destination,
      current_simulated_time: checkIso,
      original_connecting_train_number: trainNo,
      original_connecting_departure: depIso ?? null,
    });
  };

  return (
    <div className="section-stack">
      <div className="panel">
        <div className="panel-header">
          <div>
            <h2>Passenger Recovery — Next Three Services</h2>
            <p className="muted">
              Queries <code>POST /recovery/options</code> using simulated train
              schedules and reservation availability.
            </p>
          </div>
          <span className="pill-sim">Simulated Reservations</span>
        </div>

        <div className="disclaimer-box">
          <strong>Important Railway Booking Notice:</strong>{" "}
          {recovery?.booking_disclaimer ?? DEFAULT_BOOKING_DISCLAIMER}
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <label className="field">
            <span>Interchange Station</span>
            <input
              type="text"
              value={station}
              onChange={(e) => setStation(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Destination Station</span>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Original Connecting Train</span>
            <input
              type="text"
              value={trainNo}
              onChange={(e) => setTrainNo(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Simulated Time (UTC ISO)</span>
            <input
              type="text"
              value={simTime}
              onChange={(e) => setSimTime(e.target.value)}
            />
          </label>
          <div className="field field-wide button-row">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? "Checking Alternatives..." : "Check Recovery Options"}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={handlePostDepartureCheck}
            >
              Simulate Missed Connection (+10m Past Departure)
            </button>
            {currentEvaluation && (
              <div className="kpi-badge-row">
                <span className="muted">Current Alert:</span>
                <StatusBadge
                  label={currentEvaluation.state}
                  tone={alertStateTone(currentEvaluation.state)}
                />
              </div>
            )}
          </div>
        </form>

        {error && <div className="alert-banner alert-banner-error">{error}</div>}

        {!recovery && !loading && !error && (
          <div className="empty-state">
            Click <strong>Check Recovery Options</strong> (or simulate a missed
            connection) to query the recovery engine.
          </div>
        )}

        {recovery && (
          <div className="recovery-results">
            <div className="recovery-status-row">
              <StatusBadge
                label={recovery.recovery_status}
                tone={recoveryTone(recovery.recovery_status)}
              />
              <span>
                <strong>Alternatives Found:</strong>{" "}
                {recovery.alternatives_count} (max 3)
              </span>
            </div>
            <p className="muted">{recovery.message}</p>
            <p className="field-hint">
              Activation check: {recovery.activation_reason}
            </p>

            {recovery.alternatives.length > 0 && (
              <div className="alt-grid">
                {recovery.alternatives.map((alt) => (
                  <article key={alt.train_number} className="alt-card">
                    <div className="alt-card-top">
                      <div>
                        <h4>{alt.train_name}</h4>
                        <span className="muted">
                          {alt.train_number} · {alt.origin_station} →{" "}
                          {alt.destination_station}
                        </span>
                      </div>
                      <StatusBadge
                        label={alt.reservation_status}
                        tone={reservationStatusTone(alt.reservation_status)}
                      />
                    </div>
                    <dl className="kv-list">
                      <dt>Departure</dt>
                      <dd>{formatUtcTime(alt.departure_time)}</dd>
                      <dt>Arrival</dt>
                      <dd>{formatUtcTime(alt.arrival_time)}</dd>
                      <dt>Duration</dt>
                      <dd>{alt.journey_duration_minutes} min</dd>
                      <dt>Bookable</dt>
                      <dd>
                        {alt.bookable
                          ? alt.availability_confirmed
                            ? "Yes (Confirmed availability)"
                            : "Conditional (RAC / Waitlist — separate ticket)"
                          : "No / Unconfirmed availability"}
                      </dd>
                    </dl>
                    <p className="alt-explanation">
                      {alt.suitability_explanation}
                    </p>
                  </article>
                ))}
              </div>
            )}

            {recovery.unavailable_services.length > 0 && (
              <div className="unavailable-box">
                <h4>
                  Unavailable Services Excluded from Bookable Recommendations
                </h4>
                <ul className="compact-list">
                  {recovery.unavailable_services.map((svc) => (
                    <li key={svc.train_number}>
                      <StatusBadge label={svc.reservation_status} tone="critical" />{" "}
                      <strong>
                        {svc.train_number} ({svc.train_name})
                      </strong>{" "}
                      at {formatUtcTime(svc.departure_time)} —{" "}
                      {svc.suitability_explanation}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
