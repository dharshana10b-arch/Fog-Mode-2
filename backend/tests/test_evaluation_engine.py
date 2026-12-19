"""Deterministic unit tests for the Stage 3 evaluation engine and baselines."""

from datetime import datetime, timezone

from app.evaluation_engine import (
    aggregate_approach_metrics,
    evaluate_baseline_a_tick,
    evaluate_baseline_b_tick,
    evaluate_scenarios,
)
from app.models import (
    ETAPattern,
    ETAUpdate,
    JourneyContext,
    ScenarioApproachOutcome,
    ScenarioDefinition,
    ScenarioGroundTruth,
    SimulationParameters,
)


def utc(hour: int, minute: int) -> datetime:
    return datetime(2026, 12, 18, hour, minute, tzinfo=timezone.utc)


def _custom_scenario(
    scenario_id: str,
    *,
    sched_arr: datetime,
    conn_dep: datetime,
    init_delay: float,
    final_delay: float,
    pattern: ETAPattern,
    actual_arrival: datetime,
    actual_transfer: float,
    min_tr: float = 10.0,
    max_tr: float = 20.0,
) -> ScenarioDefinition:
    missed = (
        actual_arrival.timestamp() + actual_transfer * 60.0
    ) > conn_dep.timestamp()
    return ScenarioDefinition(
        scenario_id=scenario_id,
        title=f"Synthetic {scenario_id}",
        category="unit_test",
        description="Unit test scenario",
        journey=JourneyContext(
            journey_id=f"J-{scenario_id}",
            route_id="DEL-CNB-LKO",
            incoming_train_id="SIM-12004",
            connecting_train_id="SIM-12180",
            scheduled_arrival=sched_arr,
            connecting_departure=conn_dep,
            min_transfer_minutes=min_tr,
            max_transfer_minutes=max_tr,
            safety_buffer_minutes=5.0,
            passenger_action_minutes=30.0,
        ),
        simulation=SimulationParameters(
            simulation_start=utc(10, 0),
            simulation_end=utc(11, 20),
            update_interval_minutes=20,
            seed=42,
            pattern=pattern,
            initial_delay_minutes=init_delay,
            final_delay_minutes=final_delay,
        ),
        ground_truth=ScenarioGroundTruth(
            actual_arrival=actual_arrival,
            actual_transfer_minutes=actual_transfer,
            connection_missed=missed,
        ),
    )


def test_baseline_a_fixed_delay_threshold_behavior() -> None:
    """Baseline A triggers strictly when reported delay > 10 minutes."""
    sched = utc(11, 0)
    assert evaluate_baseline_a_tick(sched, []) is False
    assert (
        evaluate_baseline_a_tick(
            sched, [ETAUpdate(observed_at=utc(10, 0), eta=utc(11, 10))]
        )
        is False
    )
    assert (
        evaluate_baseline_a_tick(
            sched, [ETAUpdate(observed_at=utc(10, 0), eta=utc(11, 11))]
        )
        is True
    )


def test_baseline_b_eta_exceeds_departure_behavior() -> None:
    """Baseline B triggers strictly when latest ETA > connecting train departure."""
    dep = utc(12, 0)
    assert evaluate_baseline_b_tick(dep, []) is False
    assert (
        evaluate_baseline_b_tick(
            dep, [ETAUpdate(observed_at=utc(10, 0), eta=utc(12, 0))]
        )
        is False
    )
    assert (
        evaluate_baseline_b_tick(
            dep, [ETAUpdate(observed_at=utc(10, 0), eta=utc(12, 1))]
        )
        is True
    )


def test_false_alert_and_missed_alert_calculations() -> None:
    """Verify false alerts, missed alerts, and duplicate counting on synthetic scenarios."""
    # Safe connection with 15m delay & 50m margin -> Baseline A triggers false alerts; Fog Mode stays SAFE.
    safe_ample = _custom_scenario(
        "SYN-SAFE",
        sched_arr=utc(11, 10),
        conn_dep=utc(12, 0),
        init_delay=15.0,
        final_delay=15.0,
        pattern=ETAPattern.STABLE,
        actual_arrival=utc(11, 25),
        actual_transfer=14.0,
    )
    # Missed connection with only 8m delay on tight 12m schedule -> both Baselines miss it; Fog Mode alerts!
    tight_missed = _custom_scenario(
        "SYN-MISS",
        sched_arr=utc(11, 45),
        conn_dep=utc(12, 0),
        init_delay=8.0,
        final_delay=8.0,
        pattern=ETAPattern.STABLE,
        actual_arrival=utc(11, 53),
        actual_transfer=14.0,
    )

    res = evaluate_scenarios([safe_ample, tight_missed])
    assert res.total_scenarios == 2

    # Fog Mode: 0 false alerts, 0 missed alerts, 0 duplicates
    assert res.fog_mode_metrics.false_alerts == 0
    assert res.fog_mode_metrics.false_alert_rate == 0.0
    assert res.fog_mode_metrics.missed_connection_alerts == 0
    assert res.fog_mode_metrics.missed_connection_alert_rate == 0.0
    assert res.fog_mode_metrics.duplicate_alert_count == 0

    # Baseline A: 1 false alert on SYN-SAFE, 1 missed alert on SYN-MISS, repeats on 5 ticks -> 4 duplicates
    assert res.baseline_a_metrics.false_alerts == 1
    assert res.baseline_a_metrics.false_alert_rate == 1.0
    assert res.baseline_a_metrics.missed_connection_alerts == 1
    assert res.baseline_a_metrics.missed_connection_alert_rate == 1.0
    assert res.baseline_a_metrics.duplicate_alert_count == 4

    # Baseline B: never fires (ETA <= 12:00 in both) -> 0 false alerts, 1 missed alert
    assert res.baseline_b_metrics.false_alerts == 0
    assert res.baseline_b_metrics.missed_connection_alerts == 1
    assert res.baseline_b_metrics.missed_connection_alert_rate == 1.0


def test_division_by_zero_protection_in_metrics() -> None:
    """Metric aggregation must handle empty, all-safe, and all-missed inputs safely."""
    empty_metrics = aggregate_approach_metrics("Empty", [])
    assert empty_metrics.false_alert_rate == 0.0
    assert empty_metrics.missed_connection_alert_rate == 0.0
    assert empty_metrics.average_alert_lead_time_minutes == 0.0
    assert empty_metrics.recovery_recognition_rate == 0.0

    no_alert_safe = ScenarioApproachOutcome(
        approach_name="Test",
        alert_issued=False,
        first_alert_time=None,
        lead_time_minutes=None,
        false_alert=False,
        missed_alert=False,
        actionable_alerts_fired=0,
        duplicate_alerts=0,
        recovery_recognized=False,
    )
    all_safe = aggregate_approach_metrics("AllSafe", [(False, no_alert_safe)])
    assert all_safe.missed_connection_alert_rate == 0.0
    assert all_safe.recovery_recognition_rate == 0.0


def test_evaluation_is_reproducible() -> None:
    """Two consecutive full evaluations yield byte-for-byte identical metrics."""
    res1 = evaluate_scenarios()
    res2 = evaluate_scenarios()

    assert res1.fog_mode_metrics == res2.fog_mode_metrics
    assert res1.baseline_a_metrics == res2.baseline_a_metrics
    assert res1.baseline_b_metrics == res2.baseline_b_metrics
    assert res1.per_scenario_results == res2.per_scenario_results
