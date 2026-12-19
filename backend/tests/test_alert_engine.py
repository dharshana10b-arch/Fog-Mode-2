"""Comprehensive deterministic unit tests for the Stage 2 alert engine."""

from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.alert_engine import (
    ConnectionAlertMonitor,
    compute_decision_deadline,
    detect_eta_trend,
    evaluate_connection,
)
from app.models import (
    AlertEngineConfig,
    AlertSessionState,
    AlertState,
    ETATrend,
    ETAUpdate,
    FogObservation,
    FogSeverity,
    JourneyContext,
)


def utc(hour: int, minute: int, day: int = 18) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=timezone.utc)


def make_journey(
    *,
    scheduled_arrival: datetime | None = None,
    connecting_departure: datetime | None = None,
    min_transfer_minutes: float = 10.0,
    max_transfer_minutes: float = 20.0,
    safety_buffer_minutes: float = 5.0,
    passenger_action_minutes: float = 30.0,
    route_id: str = "R-NORTH-1",
) -> JourneyContext:
    return JourneyContext(
        journey_id="JRN-100",
        route_id=route_id,
        incoming_train_id="TR-101",
        connecting_train_id="TR-202",
        scheduled_arrival=scheduled_arrival or utc(17, 25),
        connecting_departure=connecting_departure or utc(18, 0),
        min_transfer_minutes=min_transfer_minutes,
        max_transfer_minutes=max_transfer_minutes,
        safety_buffer_minutes=safety_buffer_minutes,
        passenger_action_minutes=passenger_action_minutes,
    )


def test_decision_deadline_exact_example() -> None:
    """18:00 departure - 20m max transfer - 5m safety buffer - 30m action = 17:05."""
    journey = make_journey(
        connecting_departure=utc(18, 0),
        min_transfer_minutes=10.0,
        max_transfer_minutes=20.0,
        safety_buffer_minutes=5.0,
        passenger_action_minutes=30.0,
    )
    assert compute_decision_deadline(journey) == utc(17, 5)


def test_decision_deadline_overnight_journey() -> None:
    """UTC-aware datetimes handle midnight crossings cleanly."""
    journey = make_journey(
        scheduled_arrival=utc(23, 50, day=18),
        connecting_departure=utc(0, 20, day=19),
        min_transfer_minutes=10.0,
        max_transfer_minutes=20.0,
        safety_buffer_minutes=5.0,
        passenger_action_minutes=30.0,
    )
    assert compute_decision_deadline(journey) == utc(23, 25, day=18)


def test_scenario_1_initially_delayed_then_progressively_recovers() -> None:
    """Scenario 1: Train starts delayed (WARNING/CRITICAL) then progressively recovers."""
    journey = make_journey()
    monitor = ConnectionAlertMonitor()

    updates = [
        ETAUpdate(observed_at=utc(16, 15), eta=utc(17, 45)),  # margin 15m -> high risk
    ]
    res1 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 20))
    assert res1.state in (AlertState.WARNING, AlertState.CRITICAL)
    assert res1.miss_probability is not None
    assert res1.miss_probability > 0.40
    assert res1.should_notify is True

    # Progressively improving ETAs
    updates.append(ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 36)))
    res2 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 32))
    assert res2.eta_trend == ETATrend.RECOVERING
    assert res2.miss_probability is not None
    assert res2.miss_probability < res1.miss_probability

    updates.append(ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 22)))
    res3 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 46))
    assert res3.eta_trend == ETATrend.RECOVERING
    assert res3.miss_probability is not None
    assert res3.miss_probability < 0.10
    assert res3.state == AlertState.RECOVERED
    assert res3.should_notify is True


def test_scenario_2_initially_on_time_then_becomes_delayed() -> None:
    """Scenario 2: Train is initially safe, then progressive delays trigger an actionable warning."""
    journey = make_journey()
    monitor = ConnectionAlertMonitor()

    updates = [ETAUpdate(observed_at=utc(16, 15), eta=utc(17, 20))]
    res1 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 18))
    assert res1.state == AlertState.SAFE
    assert res1.should_notify is False

    updates.append(ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 33)))
    res2 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 32))
    assert res2.eta_trend == ETATrend.WORSENING
    assert res2.miss_probability is not None and res2.miss_probability > res1.miss_probability

    updates.append(ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 43)))
    res3 = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 46))
    assert res3.eta_trend == ETATrend.WORSENING
    assert res3.state in (AlertState.WARNING, AlertState.CRITICAL)
    assert res3.should_notify is True


def test_scenario_3_severe_delay_triggers_critical() -> None:
    """Scenario 3: Severe delay where connection is genuinely at very high risk produces CRITICAL."""
    journey = make_journey()
    updates = [
        ETAUpdate(observed_at=utc(16, 40), eta=utc(17, 40)),
        ETAUpdate(observed_at=utc(16, 55), eta=utc(17, 52)),  # only 8m margin (< min transfer 10m)
    ]
    res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 56))
    assert res.state == AlertState.CRITICAL
    assert res.miss_probability is not None and res.miss_probability >= 0.75
    assert res.should_notify is True


def test_small_delay_does_not_trigger_critical() -> None:
    """CRITICAL must represent severe risk, not a small harmless delay."""
    journey = make_journey(scheduled_arrival=utc(17, 15))
    # 5 min late (17:20) still leaves 40 min margin (required 25 min)
    updates = [
        ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 15)),
        ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 20)),
    ]
    res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 46))
    assert res.state == AlertState.SAFE
    assert res.miss_probability is not None and res.miss_probability < 0.05


def test_scenario_4_no_updates_returns_uncertain_not_100_percent() -> None:
    """Scenario 4: Missing ETA updates return UNCERTAIN with miss_probability=None."""
    journey = make_journey()
    res = evaluate_connection(journey, [], [], evaluation_time=utc(16, 40))
    assert res.state == AlertState.UNCERTAIN
    assert res.miss_probability is None
    assert res.eta_trend == ETATrend.UNKNOWN
    assert any("no valid eta updates" in r.lower() for r in res.reasons)


def test_future_only_updates_treated_as_unavailable() -> None:
    """Updates timestamped after evaluation_time must not leak causal future info."""
    journey = make_journey()
    updates = [ETAUpdate(observed_at=utc(17, 0), eta=utc(17, 25))]
    res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 45))
    assert res.state == AlertState.UNCERTAIN
    assert res.miss_probability is None


def test_scenario_5_stale_updates_increase_uncertainty_and_mark_uncertain() -> None:
    """Scenario 5: Moderately stale widens sigma; severely stale yields UNCERTAIN with age."""
    journey = make_journey()
    cfg = AlertEngineConfig(
        stale_threshold_minutes=15.0,
        stale_uncertain_threshold_minutes=30.0,
    )
    updates = [ETAUpdate(observed_at=utc(16, 0), eta=utc(17, 25))]

    fresh = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 10), config=cfg)
    mod_stale = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 22), config=cfg)
    sev_stale = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 35), config=cfg)

    assert fresh.is_stale is False
    assert mod_stale.is_stale is True
    assert mod_stale.uncertainty is not None and fresh.uncertainty is not None
    assert mod_stale.uncertainty.stale_sigma_minutes > 0.0
    assert mod_stale.uncertainty.eta_sigma_minutes > fresh.uncertainty.eta_sigma_minutes
    assert any("22.0 min old" in r for r in mod_stale.reasons)

    assert sev_stale.state == AlertState.UNCERTAIN
    assert sev_stale.miss_probability is None
    assert sev_stale.uncertainty is not None
    assert sev_stale.uncertainty.stale_sigma_minutes > mod_stale.uncertainty.stale_sigma_minutes
    assert any("35.0 min" in r for r in sev_stale.reasons)


def test_scenario_6_fresh_relevant_fog_widens_uncertainty_without_shifting_eta() -> None:
    """Scenario 6: Fresh MODERATE/DENSE fog on route widens uncertainty without fixed delay shift."""
    journey = make_journey(route_id="R-FOG-LINE")
    updates = [ETAUpdate(observed_at=utc(16, 40), eta=utc(17, 35))]

    clear_res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 45))
    mod_fog = FogObservation(
        route_id="R-FOG-LINE",
        observed_at=utc(16, 35),
        severity=FogSeverity.MODERATE,
        visibility_meters=250.0,
    )
    dense_fog = FogObservation(
        route_id="R-FOG-LINE",
        observed_at=utc(16, 40),
        severity=FogSeverity.DENSE,
        visibility_meters=60.0,
    )
    mod_res = evaluate_connection(journey, updates, [mod_fog], evaluation_time=utc(16, 45))
    dense_res = evaluate_connection(journey, updates, [dense_fog], evaluation_time=utc(16, 45))

    assert clear_res.fog_applied is False
    assert mod_res.fog_applied is True
    assert dense_res.fog_applied is True
    assert clear_res.latest_eta == mod_res.latest_eta == dense_res.latest_eta == utc(17, 35)
    assert clear_res.uncertainty is not None
    assert mod_res.uncertainty is not None
    assert dense_res.uncertainty is not None
    assert (
        clear_res.uncertainty.eta_sigma_minutes
        < mod_res.uncertainty.eta_sigma_minutes
        < dense_res.uncertainty.eta_sigma_minutes
    )
    assert mod_res.miss_probability is not None and clear_res.miss_probability is not None
    assert mod_res.miss_probability > clear_res.miss_probability


def test_scenario_7_unrelated_route_fog_has_no_effect() -> None:
    """Scenario 7: Fog on a different route must not affect this journey's uncertainty."""
    journey = make_journey(route_id="R-NORTH-1")
    updates = [ETAUpdate(observed_at=utc(16, 40), eta=utc(17, 35))]
    other_fog = FogObservation(
        route_id="R-SOUTH-9",
        observed_at=utc(16, 42),
        severity=FogSeverity.DENSE,
    )

    baseline = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 45))
    with_other = evaluate_connection(journey, updates, [other_fog], evaluation_time=utc(16, 45))

    assert with_other.fog_applied is False
    assert with_other.active_fog_severity == FogSeverity.NONE
    assert with_other.uncertainty == baseline.uncertainty
    assert with_other.miss_probability == baseline.miss_probability


def test_scenario_8_stale_fog_observation_has_no_effect() -> None:
    """Scenario 8: Fog older than fog_max_age_minutes must not influence current uncertainty."""
    journey = make_journey(route_id="R-NORTH-1")
    cfg = AlertEngineConfig(fog_max_age_minutes=45.0)
    updates = [ETAUpdate(observed_at=utc(16, 40), eta=utc(17, 35))]
    stale_fog = FogObservation(
        route_id="R-NORTH-1",
        observed_at=utc(15, 50),  # 55 min old at 16:45
        severity=FogSeverity.DENSE,
    )

    baseline = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 45), config=cfg)
    with_stale_fog = evaluate_connection(
        journey, updates, [stale_fog], evaluation_time=utc(16, 45), config=cfg
    )

    assert with_stale_fog.fog_applied is False
    assert with_stale_fog.active_fog_severity == FogSeverity.NONE
    assert with_stale_fog.uncertainty == baseline.uncertainty


def test_scenario_9_eta_improves_after_earlier_warning_emits_recovered() -> None:
    """Scenario 9: Issuing WARNING then improving into safe band emits RECOVERED."""
    journey = make_journey()
    monitor = ConnectionAlertMonitor()

    warn_res = monitor.evaluate(
        journey,
        [ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 42))],
        [],
        evaluation_time=utc(16, 32),
    )
    assert warn_res.state == AlertState.WARNING
    assert warn_res.should_notify is True

    # Intermediate improvement to WATCH, then full recovery
    watch_res = monitor.evaluate(
        journey,
        [
            ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 42)),
            ETAUpdate(observed_at=utc(16, 38), eta=utc(17, 36)),
        ],
        [],
        evaluation_time=utc(16, 40),
    )
    assert watch_res.state == AlertState.WATCH

    rec_res = monitor.evaluate(
        journey,
        [
            ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 42)),
            ETAUpdate(observed_at=utc(16, 38), eta=utc(17, 36)),
            ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 20)),
        ],
        [],
        evaluation_time=utc(16, 46),
    )
    assert rec_res.state == AlertState.RECOVERED
    assert rec_res.should_notify is True


def test_scenario_10_repeated_identical_evaluations_are_deduplicated() -> None:
    """Scenario 10: Identical consecutive evaluations prevent duplicate notifications."""
    journey = make_journey()
    monitor = ConnectionAlertMonitor()
    updates = [ETAUpdate(observed_at=utc(16, 40), eta=utc(17, 42))]

    first = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 42))
    second = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 43))
    third = monitor.evaluate(journey, updates, [], evaluation_time=utc(16, 44))

    assert first.state == AlertState.WARNING
    assert first.should_notify is True
    assert first.deduplicated is False

    assert second.state == AlertState.WARNING
    assert second.should_notify is False
    assert second.deduplicated is True

    assert third.state == AlertState.WARNING
    assert third.should_notify is False
    assert third.deduplicated is True


def test_scenario_11_approaching_decision_deadline_produces_actionable_warning() -> None:
    """Scenario 11: Inside the early-warning window near decision deadline, warning fires."""
    journey = make_journey()  # decision deadline = 17:05
    cfg = AlertEngineConfig(early_warning_window_minutes=60.0)  # window opens 16:05
    updates = [ETAUpdate(observed_at=utc(16, 50), eta=utc(17, 42))]

    res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 52), config=cfg)
    assert res.decision_deadline == utc(17, 5)
    assert res.early_warning_suppressed is False
    assert res.state == AlertState.WARNING
    assert res.should_notify is True


def test_scenario_12_early_warning_suppression_never_suppresses_past_deadline() -> None:
    """Scenario 12: Far-ahead warnings are controlled, but post-deadline warnings are never suppressed."""
    journey = make_journey()  # decision deadline = 17:05
    cfg = AlertEngineConfig(early_warning_window_minutes=60.0)  # opens at 16:05
    monitor = ConnectionAlertMonitor(config=cfg)

    # 14:30 is well before 16:05 early-warning start
    early_res = monitor.evaluate(
        journey,
        [ETAUpdate(observed_at=utc(14, 28), eta=utc(17, 43))],
        [],
        evaluation_time=utc(14, 30),
    )
    assert early_res.raw_state in (AlertState.WARNING, AlertState.CRITICAL)
    assert early_res.early_warning_suppressed is True
    assert early_res.state == AlertState.WATCH
    assert early_res.should_notify is False

    # 17:05 is AT decision deadline: cannot be suppressed even if early_warning_window=0
    strict_cfg = AlertEngineConfig(early_warning_window_minutes=0.0)
    at_deadline = evaluate_connection(
        journey,
        [ETAUpdate(observed_at=utc(17, 3), eta=utc(17, 43))],
        [],
        evaluation_time=utc(17, 5),
        config=strict_cfg,
    )
    assert at_deadline.past_decision_deadline is True
    assert at_deadline.early_warning_suppressed is False
    assert at_deadline.state in (AlertState.WARNING, AlertState.CRITICAL)
    assert at_deadline.should_notify is True

    # 17:10 is PAST decision deadline: actionable alert fires cleanly
    past_deadline = monitor.evaluate(
        journey,
        [ETAUpdate(observed_at=utc(17, 8), eta=utc(17, 43))],
        [],
        evaluation_time=utc(17, 10),
    )
    assert past_deadline.past_decision_deadline is True
    assert past_deadline.early_warning_suppressed is False
    assert past_deadline.state in (AlertState.WARNING, AlertState.CRITICAL)
    assert past_deadline.should_notify is True


def test_scenario_13_transfer_time_variability_increases_required_margin_and_risk() -> None:
    """Scenario 13: Increasing max_transfer_minutes increases required margin, deadline lead, and risk."""
    tight_transfer = make_journey(min_transfer_minutes=10.0, max_transfer_minutes=15.0)
    wide_transfer = make_journey(min_transfer_minutes=10.0, max_transfer_minutes=28.0)

    updates = [ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 36))]  # 24m margin

    tight_res = evaluate_connection(tight_transfer, updates, [], evaluation_time=utc(16, 46))
    wide_res = evaluate_connection(wide_transfer, updates, [], evaluation_time=utc(16, 46))

    assert wide_res.required_margin_minutes > tight_res.required_margin_minutes
    assert wide_res.decision_deadline < tight_res.decision_deadline
    assert tight_res.uncertainty is not None and wide_res.uncertainty is not None
    assert wide_res.uncertainty.transfer_sigma_minutes > tight_res.uncertainty.transfer_sigma_minutes
    assert tight_res.miss_probability is not None and wide_res.miss_probability is not None
    assert wide_res.miss_probability > tight_res.miss_probability


def test_scenario_14_insufficient_eta_history_returns_unknown_trend() -> None:
    """Scenario 14: Fewer than two valid updates produces ETATrend.UNKNOWN."""
    journey = make_journey()
    cfg = AlertEngineConfig()

    assert detect_eta_trend([], utc(16, 40), cfg) == ETATrend.UNKNOWN
    one_update = [ETAUpdate(observed_at=utc(16, 35), eta=utc(17, 30))]
    assert detect_eta_trend(one_update, utc(16, 40), cfg) == ETATrend.UNKNOWN

    res = evaluate_connection(journey, one_update, [], evaluation_time=utc(16, 40), config=cfg)
    assert res.eta_trend == ETATrend.UNKNOWN


def test_hysteresis_prevents_oscillation_near_warning_threshold() -> None:
    """Small probability dips below warning_threshold stay WARNING within hysteresis band."""
    cfg = AlertEngineConfig(
        watch_probability_threshold=0.15,
        warning_probability_threshold=0.40,
        critical_probability_threshold=0.75,
        hysteresis_margin=0.05,
    )
    journey = make_journey()
    # Craft ETA giving ~0.43 miss probability -> enters WARNING
    updates_high = [ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 39))]
    res1 = evaluate_connection(journey, updates_high, [], evaluation_time=utc(16, 46), config=cfg)
    assert res1.state == AlertState.WARNING
    assert res1.miss_probability is not None and res1.miss_probability >= 0.40

    # Slight improvement giving ~0.38 (below 0.40 entry, above 0.35 exit)
    updates_borderline = [
        ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 39)),
        ETAUpdate(
            observed_at=utc(16, 48),
            eta=datetime(2026, 12, 18, 17, 38, 30, tzinfo=timezone.utc),
        ),
    ]
    res2 = evaluate_connection(
        journey,
        updates_borderline,
        [],
        evaluation_time=utc(16, 49),
        session_state=res1.next_session_state,
        config=cfg,
    )
    assert res2.miss_probability is not None
    assert 0.35 <= res2.miss_probability < 0.40
    assert res2.state == AlertState.WARNING
    assert res2.should_notify is False

    # Further improvement below 0.35 exit threshold exits WARNING to WATCH
    updates_lower = updates_borderline + [
        ETAUpdate(observed_at=utc(16, 51), eta=utc(17, 37)),
    ]
    res3 = evaluate_connection(
        journey,
        updates_lower,
        [],
        evaluation_time=utc(16, 52),
        session_state=res2.next_session_state,
        config=cfg,
    )
    assert res3.miss_probability is not None and res3.miss_probability < 0.35
    assert res3.state == AlertState.WATCH


def test_invalid_inputs_rejected_cleanly() -> None:
    """Invalid bounds and naive datetimes fail validation rather than miscalculating."""
    with pytest.raises(ValidationError):
        JourneyContext(
            journey_id="BAD-1",
            route_id="R1",
            incoming_train_id="T1",
            connecting_train_id="T2",
            scheduled_arrival=utc(17, 0),
            connecting_departure=utc(18, 0),
            min_transfer_minutes=25.0,
            max_transfer_minutes=15.0,  # invalid: max < min
            safety_buffer_minutes=5.0,
            passenger_action_minutes=30.0,
        )

    with pytest.raises(ValidationError):
        ETAUpdate(
            observed_at=datetime(2026, 12, 18, 16, 0),  # naive datetime
            eta=utc(17, 30),
        )

    journey = make_journey()
    with pytest.raises(ValueError):
        evaluate_connection(
            journey,
            [],
            [],
            evaluation_time=datetime(2026, 12, 18, 16, 0),  # naive datetime
        )


def test_unsorted_eta_updates_are_handled_deterministically() -> None:
    """Out-of-order ETA update feeds are sorted chronologically before evaluation."""
    journey = make_journey()
    updates = [
        ETAUpdate(observed_at=utc(16, 45), eta=utc(17, 24)),
        ETAUpdate(observed_at=utc(16, 30), eta=utc(17, 42)),
    ]
    res = evaluate_connection(journey, updates, [], evaluation_time=utc(16, 46))
    assert res.latest_eta == utc(17, 24)
    assert res.eta_trend == ETATrend.RECOVERING
    assert res.state == AlertState.SAFE
