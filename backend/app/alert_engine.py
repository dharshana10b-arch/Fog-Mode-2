"""Decision-deadline-based railway connection alert engine.

This module is intentionally independent of FastAPI and AWS Lambda handlers so
the same deterministic evaluation logic can be invoked from REST endpoints,
AWS Lambda functions, simulation harnesses, or unit tests.

All timestamps are required to be timezone-aware (UTC recommended). All outputs
are derived from simulated railway and weather inputs and represent transparent
heuristic estimates rather than calibrated real-world probabilities.
"""

from __future__ import annotations

import math
from datetime import datetime, timedelta
from typing import List, Optional, Sequence, Tuple

from app.models import (
    AlertEngineConfig,
    AlertEvaluationResult,
    AlertSessionState,
    AlertState,
    ETATrend,
    ETAUpdate,
    FogObservation,
    FogSeverity,
    JourneyContext,
    UncertaintyBreakdown,
)

_FOG_RANK = {
    FogSeverity.NONE: 0,
    FogSeverity.LIGHT: 1,
    FogSeverity.MODERATE: 2,
    FogSeverity.DENSE: 3,
}


def _require_aware(dt: datetime, name: str) -> datetime:
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError(f"{name} must be timezone-aware (UTC recommended).")
    return dt


def compute_decision_deadline(journey: JourneyContext) -> datetime:
    """Compute the latest useful alert time before the connecting departure.

    Formula:
        decision_deadline = connecting_departure
                            - max_transfer_minutes
                            - safety_buffer_minutes
                            - passenger_action_minutes
    """
    lead_minutes = (
        journey.max_transfer_minutes
        + journey.safety_buffer_minutes
        + journey.passenger_action_minutes
    )
    return journey.connecting_departure - timedelta(minutes=lead_minutes)


def detect_eta_trend(
    eta_updates: Sequence[ETAUpdate],
    evaluation_time: datetime,
    config: AlertEngineConfig,
) -> ETATrend:
    """Compare successive valid ETA updates to classify recent ETA direction.

    Updates observed after ``evaluation_time`` are ignored to preserve causal
    simulation integrity. Returns ``ETATrend.UNKNOWN`` when fewer than two
    valid updates are available.
    """
    _require_aware(evaluation_time, "evaluation_time")
    valid = sorted(
        (u for u in eta_updates if u.observed_at <= evaluation_time),
        key=lambda u: u.observed_at,
    )
    if len(valid) < 2:
        return ETATrend.UNKNOWN

    recent = valid[-config.trend_window_updates :]
    step_delta_min = (recent[-1].eta - recent[-2].eta).total_seconds() / 60.0
    net_delta_min = (recent[-1].eta - recent[0].eta).total_seconds() / 60.0
    threshold = config.trend_stability_threshold_minutes

    if abs(step_delta_min) < threshold and abs(net_delta_min) < threshold:
        return ETATrend.STABLE
    if step_delta_min <= -threshold or (
        net_delta_min <= -threshold and step_delta_min <= 0.0
    ):
        return ETATrend.RECOVERING
    if step_delta_min >= threshold or (
        net_delta_min >= threshold and step_delta_min >= 0.0
    ):
        return ETATrend.WORSENING
    return ETATrend.STABLE


def select_active_fog(
    fog_observations: Sequence[FogObservation],
    route_id: str,
    evaluation_time: datetime,
    config: AlertEngineConfig,
) -> Tuple[FogSeverity, float]:
    """Return the active fog severity and uncertainty widening for a route.

    Only observations matching ``route_id`` within ``[0, fog_max_age_minutes]``
    relative to ``evaluation_time`` are considered. Fog widens ETA uncertainty
    without shifting the expected arrival time by fixed delay minutes.
    """
    _require_aware(evaluation_time, "evaluation_time")
    best_severity = FogSeverity.NONE
    for obs in fog_observations:
        if obs.route_id != route_id:
            continue
        age_minutes = (evaluation_time - obs.observed_at).total_seconds() / 60.0
        if age_minutes < 0.0 or age_minutes > config.fog_max_age_minutes:
            continue
        if _FOG_RANK[obs.severity] > _FOG_RANK[best_severity]:
            best_severity = obs.severity

    fog_sigma = config.fog_uncertainty_minutes.get(best_severity, 0.0)
    return best_severity, fog_sigma


def compute_uncertainty_breakdown(
    journey: JourneyContext,
    latest_update: ETAUpdate,
    evaluation_time: datetime,
    update_age_minutes: float,
    fog_sigma_minutes: float,
    config: AlertEngineConfig,
) -> UncertaintyBreakdown:
    """Compute ETA, staleness, fog, and transfer-time uncertainty components.

    Independent ETA uncertainty components (base, forecast horizon, staleness,
    and active route fog) are combined in quadrature:
        eta_sigma = sqrt(base^2 + horizon^2 + stale^2 + fog^2)

    Transfer time over [min_transfer, max_transfer] is modeled with standard
    deviation (max_transfer - min_transfer) / 4 (treating the range as ~4 sigma).
    Total margin standard deviation is sqrt(eta_sigma^2 + transfer_sigma^2).
    """
    base_sigma = config.base_eta_uncertainty_minutes
    hours_to_eta = max(
        0.0, (latest_update.eta - evaluation_time).total_seconds() / 3600.0
    )
    horizon_sigma = min(
        config.max_horizon_uncertainty_minutes,
        hours_to_eta * config.horizon_uncertainty_per_hour_minutes,
    )

    if update_age_minutes <= config.stale_threshold_minutes:
        stale_sigma = 0.0
    else:
        stale_sigma = min(
            config.max_stale_uncertainty_minutes,
            (update_age_minutes - config.stale_threshold_minutes)
            * config.stale_uncertainty_per_minute,
        )

    eta_sigma = math.sqrt(
        base_sigma**2 + horizon_sigma**2 + stale_sigma**2 + fog_sigma_minutes**2
    )
    transfer_sigma = (
        journey.max_transfer_minutes - journey.min_transfer_minutes
    ) / 4.0
    total_sigma = math.sqrt(eta_sigma**2 + transfer_sigma**2)

    return UncertaintyBreakdown(
        base_sigma_minutes=round(base_sigma, 3),
        horizon_sigma_minutes=round(horizon_sigma, 3),
        stale_sigma_minutes=round(stale_sigma, 3),
        fog_sigma_minutes=round(fog_sigma_minutes, 3),
        eta_sigma_minutes=round(eta_sigma, 3),
        transfer_sigma_minutes=round(transfer_sigma, 3),
        total_sigma_minutes=round(total_sigma, 3),
    )


def compute_connection_miss_probability(
    journey: JourneyContext,
    latest_eta: datetime,
    total_sigma_minutes: float,
) -> Tuple[float, float, float, float]:
    """Estimate heuristic probability of missing the connecting train.

    Model:
        scheduled_margin = connecting_departure - latest_eta
        required_margin  = max_transfer_minutes + safety_buffer_minutes
        expected_transfer = (min_transfer_minutes + max_transfer_minutes) / 2
        expected_slack   = scheduled_margin - expected_transfer - safety_buffer_minutes

    Under a transparent Gaussian heuristic Slack ~ N(expected_slack, total_sigma^2),
        P(miss) = P(Slack < 0) = Phi(-expected_slack / total_sigma).

    Returns:
        (miss_probability, scheduled_margin_minutes, required_margin_minutes, expected_slack_minutes)
    """
    scheduled_margin = (
        journey.connecting_departure - latest_eta
    ).total_seconds() / 60.0
    required_margin = journey.max_transfer_minutes + journey.safety_buffer_minutes
    expected_transfer = (
        journey.min_transfer_minutes + journey.max_transfer_minutes
    ) / 2.0
    expected_slack = (
        scheduled_margin - expected_transfer - journey.safety_buffer_minutes
    )

    if total_sigma_minutes <= 0.0:
        miss_prob = 1.0 if expected_slack < 0.0 else 0.0
    else:
        z_score = -expected_slack / total_sigma_minutes
        miss_prob = 0.5 * (1.0 + math.erf(z_score / math.sqrt(2.0)))
        miss_prob = max(0.0, min(1.0, miss_prob))

    return (
        round(miss_prob, 4),
        round(scheduled_margin, 2),
        round(required_margin, 2),
        round(expected_slack, 2),
    )


def _classify_with_hysteresis(
    miss_probability: float,
    session: AlertSessionState,
    config: AlertEngineConfig,
) -> AlertState:
    """Map miss probability to an AlertState with hysteresis and recovery support."""
    watch_th = config.watch_probability_threshold
    warn_th = config.warning_probability_threshold
    crit_th = config.critical_probability_threshold
    h = config.hysteresis_margin

    crit_exit = max(warn_th, crit_th - h)
    warn_exit = max(watch_th, warn_th - h)
    watch_exit = max(0.0, watch_th - h)

    prev = session.last_state

    if miss_probability >= crit_th or (
        prev == AlertState.CRITICAL and miss_probability >= crit_exit
    ):
        return AlertState.CRITICAL
    if miss_probability >= warn_th or (
        prev == AlertState.WARNING and miss_probability >= warn_exit
    ):
        return AlertState.WARNING
    if miss_probability >= watch_th or (
        prev == AlertState.WATCH and miss_probability >= watch_exit
    ):
        return AlertState.WATCH

    # Risk is below WATCH exit band. Check if recovering from an earlier warning.
    if session.had_active_warning or prev == AlertState.RECOVERED:
        return AlertState.RECOVERED
    return AlertState.SAFE


def evaluate_connection(
    journey: JourneyContext,
    eta_updates: Sequence[ETAUpdate],
    fog_observations: Sequence[FogObservation],
    evaluation_time: datetime,
    session_state: Optional[AlertSessionState] = None,
    config: Optional[AlertEngineConfig] = None,
) -> AlertEvaluationResult:
    """Evaluate missed-connection risk and alert state for a simulated journey.

    This function is pure and deterministic given its inputs. Callers can pass
    ``result.next_session_state`` back into subsequent evaluations to enable
    hysteresis, deduplication, and recovery recognition.
    """
    _require_aware(evaluation_time, "evaluation_time")
    cfg = config or AlertEngineConfig()
    session = session_state or AlertSessionState()

    decision_deadline = compute_decision_deadline(journey)
    early_warning_start = decision_deadline - timedelta(
        minutes=cfg.early_warning_window_minutes
    )
    past_decision_deadline = evaluation_time >= decision_deadline
    required_margin = round(
        journey.max_transfer_minutes + journey.safety_buffer_minutes, 2
    )

    valid_updates = sorted(
        (u for u in eta_updates if u.observed_at <= evaluation_time),
        key=lambda u: u.observed_at,
    )
    eta_trend = detect_eta_trend(valid_updates, evaluation_time, cfg)
    fog_severity, fog_sigma = select_active_fog(
        fog_observations, journey.route_id, evaluation_time, cfg
    )
    fog_applied = fog_sigma > 0.0

    reasons: List[str] = []

    if not valid_updates:
        reasons.append(
            "No valid ETA updates available at evaluation time; returning UNCERTAIN rather than assuming delay or safety."
        )
        if fog_applied:
            reasons.append(
                f"Active {fog_severity.value} fog on route {journey.route_id} widens uncertainty by {fog_sigma:.1f} min."
            )
        final_state = AlertState.UNCERTAIN
        state_changed = session.last_state != final_state
        should_notify = state_changed
        deduplicated = not state_changed

        next_session = AlertSessionState(
            last_state=final_state,
            last_notified_state=(
                final_state if should_notify else session.last_notified_state
            ),
            last_miss_probability=None,
            had_active_warning=session.had_active_warning,
            last_evaluated_at=evaluation_time,
        )
        return AlertEvaluationResult(
            journey_id=journey.journey_id,
            evaluation_time=evaluation_time,
            state=final_state,
            raw_state=final_state,
            should_notify=should_notify,
            deduplicated=deduplicated,
            early_warning_suppressed=False,
            decision_deadline=decision_deadline,
            early_warning_start=early_warning_start,
            past_decision_deadline=past_decision_deadline,
            miss_probability=None,
            latest_eta=None,
            last_update_at=None,
            last_update_age_minutes=None,
            is_stale=True,
            eta_trend=eta_trend,
            scheduled_margin_minutes=None,
            required_margin_minutes=required_margin,
            expected_slack_minutes=None,
            active_fog_severity=fog_severity,
            fog_applied=fog_applied,
            uncertainty=None,
            reasons=reasons,
            summary="Connection status UNCERTAIN: no valid ETA updates available.",
            next_session_state=next_session,
            simulated=journey.simulated,
        )

    latest_update = valid_updates[-1]
    update_age_minutes = round(
        (evaluation_time - latest_update.observed_at).total_seconds() / 60.0, 2
    )
    is_stale = update_age_minutes > cfg.stale_threshold_minutes
    severely_stale = update_age_minutes >= cfg.stale_uncertain_threshold_minutes

    uncertainty = compute_uncertainty_breakdown(
        journey=journey,
        latest_update=latest_update,
        evaluation_time=evaluation_time,
        update_age_minutes=update_age_minutes,
        fog_sigma_minutes=fog_sigma,
        config=cfg,
    )

    scheduled_margin = round(
        (journey.connecting_departure - latest_update.eta).total_seconds() / 60.0, 2
    )
    expected_transfer = (
        journey.min_transfer_minutes + journey.max_transfer_minutes
    ) / 2.0
    expected_slack = round(
        scheduled_margin - expected_transfer - journey.safety_buffer_minutes, 2
    )

    if is_stale:
        reasons.append(
            f"Last railway update is {update_age_minutes:.1f} min old "
            f"(stale threshold {cfg.stale_threshold_minutes:.1f} min); "
            f"uncertainty widened by {uncertainty.stale_sigma_minutes:.1f} min."
        )

    if fog_applied:
        reasons.append(
            f"Fresh {fog_severity.value} fog on route {journey.route_id} widens ETA uncertainty "
            f"by {fog_sigma:.1f} min without shifting mean ETA."
        )

    if severely_stale:
        reasons.append(
            f"Update age ({update_age_minutes:.1f} min) reached the UNCERTAIN freshness limit "
            f"({cfg.stale_uncertain_threshold_minutes:.1f} min); insufficient fresh information to establish safety or confirm delay."
        )
        raw_state = AlertState.UNCERTAIN
        final_state = AlertState.UNCERTAIN
        miss_probability: Optional[float] = None
        early_warning_suppressed = False
        state_changed = session.last_state != final_state
        should_notify = state_changed
        deduplicated = not state_changed

        next_session = AlertSessionState(
            last_state=final_state,
            last_notified_state=(
                final_state if should_notify else session.last_notified_state
            ),
            last_miss_probability=None,
            had_active_warning=session.had_active_warning,
            last_evaluated_at=evaluation_time,
        )
        return AlertEvaluationResult(
            journey_id=journey.journey_id,
            evaluation_time=evaluation_time,
            state=final_state,
            raw_state=raw_state,
            should_notify=should_notify,
            deduplicated=deduplicated,
            early_warning_suppressed=early_warning_suppressed,
            decision_deadline=decision_deadline,
            early_warning_start=early_warning_start,
            past_decision_deadline=past_decision_deadline,
            miss_probability=miss_probability,
            latest_eta=latest_update.eta,
            last_update_at=latest_update.observed_at,
            last_update_age_minutes=update_age_minutes,
            is_stale=True,
            eta_trend=eta_trend,
            scheduled_margin_minutes=scheduled_margin,
            required_margin_minutes=required_margin,
            expected_slack_minutes=expected_slack,
            active_fog_severity=fog_severity,
            fog_applied=fog_applied,
            uncertainty=uncertainty,
            reasons=reasons,
            summary=(
                f"Connection status UNCERTAIN: latest update is {update_age_minutes:.1f} min old."
            ),
            next_session_state=next_session,
            simulated=journey.simulated,
        )

    miss_prob, scheduled_margin, required_margin, expected_slack = (
        compute_connection_miss_probability(
            journey=journey,
            latest_eta=latest_update.eta,
            total_sigma_minutes=uncertainty.total_sigma_minutes,
        )
    )
    raw_state = _classify_with_hysteresis(miss_prob, session, cfg)

    # Early-warning suppression: only allowed strictly BEFORE decision_deadline
    # and BEFORE early_warning_start. Never suppress at or beyond decision_deadline.
    if (
        raw_state in (AlertState.WARNING, AlertState.CRITICAL)
        and (not past_decision_deadline)
        and (evaluation_time < early_warning_start)
    ):
        final_state = AlertState.WATCH
        early_warning_suppressed = True
        reasons.append(
            f"Raw risk is {raw_state.value} ({miss_prob * 100:.1f}% heuristic miss risk), "
            f"but evaluation is before early-warning window ({early_warning_start.isoformat()}); "
            f"held at WATCH until window opens or decision deadline ({decision_deadline.isoformat()})."
        )
    else:
        final_state = raw_state
        early_warning_suppressed = False
        if past_decision_deadline and raw_state in (
            AlertState.WARNING,
            AlertState.CRITICAL,
        ):
            reasons.append(
                f"Decision deadline ({decision_deadline.isoformat()}) has been reached or passed; "
                f"actionable {final_state.value} alert cannot be suppressed."
            )

    reasons.append(
        f"Heuristic miss risk {miss_prob * 100:.1f}% "
        f"(scheduled margin {scheduled_margin:.1f} min, required margin {required_margin:.1f} min, "
        f"total uncertainty sigma {uncertainty.total_sigma_minutes:.1f} min, trend {eta_trend.value})."
    )

    if final_state == AlertState.RECOVERED:
        reasons.append(
            "Connection risk dropped back into the safe band after an earlier warning; issuing RECOVERED."
        )

    # Deduplication & notification decision
    if early_warning_suppressed:
        should_notify = False
        deduplicated = session.last_state == final_state
    elif session.last_state is None:
        should_notify = final_state != AlertState.SAFE
        deduplicated = False
    elif final_state != session.last_state:
        # Transitioning back to SAFE from WATCH/UNCERTAIN without an active warning is non-alarming.
        should_notify = final_state != AlertState.SAFE
        deduplicated = False
    else:
        should_notify = False
        deduplicated = True

    # Track whether an active actionable warning (WARNING/CRITICAL) has been issued
    # and not yet resolved by RECOVERED.
    if final_state in (AlertState.WARNING, AlertState.CRITICAL):
        next_had_active_warning = True
    elif final_state == AlertState.RECOVERED:
        next_had_active_warning = False
    else:
        next_had_active_warning = session.had_active_warning

    next_session = AlertSessionState(
        last_state=final_state,
        last_notified_state=(
            final_state if should_notify else session.last_notified_state
        ),
        last_miss_probability=miss_prob,
        had_active_warning=next_had_active_warning,
        last_evaluated_at=evaluation_time,
    )

    summary = (
        f"{final_state.value}: heuristic miss risk {miss_prob * 100:.1f}%, "
        f"margin {scheduled_margin:.1f} min (req {required_margin:.1f} min), "
        f"trend {eta_trend.value}."
    )

    return AlertEvaluationResult(
        journey_id=journey.journey_id,
        evaluation_time=evaluation_time,
        state=final_state,
        raw_state=raw_state,
        should_notify=should_notify,
        deduplicated=deduplicated,
        early_warning_suppressed=early_warning_suppressed,
        decision_deadline=decision_deadline,
        early_warning_start=early_warning_start,
        past_decision_deadline=past_decision_deadline,
        miss_probability=miss_prob,
        latest_eta=latest_update.eta,
        last_update_at=latest_update.observed_at,
        last_update_age_minutes=update_age_minutes,
        is_stale=is_stale,
        eta_trend=eta_trend,
        scheduled_margin_minutes=scheduled_margin,
        required_margin_minutes=required_margin,
        expected_slack_minutes=expected_slack,
        active_fog_severity=fog_severity,
        fog_applied=fog_applied,
        uncertainty=uncertainty,
        reasons=reasons,
        summary=summary,
        next_session_state=next_session,
        simulated=journey.simulated,
    )


class ConnectionAlertMonitor:
    """Optional stateful wrapper holding AlertSessionState across evaluations."""

    def __init__(self, config: Optional[AlertEngineConfig] = None) -> None:
        self.config = config or AlertEngineConfig()
        self._sessions: dict[str, AlertSessionState] = {}

    def evaluate(
        self,
        journey: JourneyContext,
        eta_updates: Sequence[ETAUpdate],
        fog_observations: Sequence[FogObservation],
        evaluation_time: datetime,
    ) -> AlertEvaluationResult:
        previous = self._sessions.get(journey.journey_id)
        result = evaluate_connection(
            journey=journey,
            eta_updates=eta_updates,
            fog_observations=fog_observations,
            evaluation_time=evaluation_time,
            session_state=previous,
            config=self.config,
        )
        self._sessions[journey.journey_id] = result.next_session_state
        return result

    def get_session_state(self, journey_id: str) -> Optional[AlertSessionState]:
        return self._sessions.get(journey_id)

    def reset(self, journey_id: Optional[str] = None) -> None:
        if journey_id is None:
            self._sessions.clear()
        else:
            self._sessions.pop(journey_id, None)
