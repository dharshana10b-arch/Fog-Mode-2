"""Deterministic tests for the Stage 3 train-update simulation engine."""

from datetime import datetime, timedelta, timezone

from app.models import (
    AlertState,
    ETAPattern,
    ETATrend,
    FogObservation,
    FogSeverity,
    JourneyContext,
    ScenarioDefinition,
    ScenarioGroundTruth,
    SimulationParameters,
)
from app.simulation_engine import (
    generate_eta_updates,
    get_scenario,
    load_fog_observations,
    run_scenario_simulation,
)


def utc(hour: int, minute: int) -> datetime:
    return datetime(2026, 12, 18, hour, minute, tzinfo=timezone.utc)


def test_simulation_output_is_deterministic_with_fixed_seed() -> None:
    """Running the same noisy scenario twice with the same seed yields identical updates and states."""
    scenario = get_scenario("SCN-048")  # FLUCTUATING with noise_std=1.5
    run1 = run_scenario_simulation(scenario)
    run2 = run_scenario_simulation(scenario)

    assert run1.eta_updates == run2.eta_updates
    assert [e.miss_probability for e in run1.evaluations] == [
        e.miss_probability for e in run2.evaluations
    ]
    assert [e.state for e in run1.evaluations] == [
        e.state for e in run2.evaluations
    ]


def test_eta_updates_are_strictly_chronological_and_configurable() -> None:
    """Generated ETA updates preserve chronological order and respect interval overrides."""
    scenario = get_scenario("SCN-002")
    updates_10 = generate_eta_updates(scenario, update_interval_minutes=10)
    updates_20 = generate_eta_updates(scenario, update_interval_minutes=20)

    assert len(updates_10) > len(updates_20)
    for a, b in zip(updates_10, updates_10[1:]):
        assert a.observed_at < b.observed_at


def test_recovering_and_worsening_trends_detected() -> None:
    """Simulation feeds produce RECOVERING and WORSENING ETA trends respectively."""
    rec_sim = run_scenario_simulation(get_scenario("SCN-001"))
    worsen_sim = run_scenario_simulation(get_scenario("SCN-008"))

    assert any(ev.eta_trend == ETATrend.RECOVERING for ev in rec_sim.evaluations)
    assert any(ev.eta_trend == ETATrend.WORSENING for ev in worsen_sim.evaluations)


def test_fog_relevance_and_freshness_in_simulation() -> None:
    """Fresh route fog widens ETA uncertainty without shifting ETA; stale/unrelated fog has no effect."""
    base_scenario = get_scenario("SCN-020")  # STABLE punctual run
    clean_sim = run_scenario_simulation(base_scenario, fog_observations=[])

    fresh_route_fog = FogObservation(
        observation_id="TEST-FOG-FRESH",
        route_id=base_scenario.journey.route_id,
        observed_at=utc(10, 50),
        severity=FogSeverity.DENSE,
        visibility_meters=70.0,
    )
    stale_route_fog = FogObservation(
        observation_id="TEST-FOG-STALE",
        route_id=base_scenario.journey.route_id,
        observed_at=utc(8, 0),
        severity=FogSeverity.DENSE,
        visibility_meters=70.0,
    )
    unrelated_fog = FogObservation(
        observation_id="TEST-FOG-OTHER",
        route_id="AGC-JHS-BPL",
        observed_at=utc(10, 50),
        severity=FogSeverity.DENSE,
        visibility_meters=70.0,
    )

    fog_sim = run_scenario_simulation(base_scenario, fog_observations=[fresh_route_fog])
    stale_sim = run_scenario_simulation(base_scenario, fog_observations=[stale_route_fog])
    other_sim = run_scenario_simulation(base_scenario, fog_observations=[unrelated_fog])

    # Evaluate at 11:00 (10m after fresh fog)
    idx_1100 = next(
        i for i, ev in enumerate(clean_sim.evaluations) if ev.evaluation_time == utc(11, 0)
    )
    assert fog_sim.evaluations[idx_1100].fog_applied is True
    assert (
        fog_sim.evaluations[idx_1100].latest_eta
        == clean_sim.evaluations[idx_1100].latest_eta
    )
    assert (
        fog_sim.evaluations[idx_1100].uncertainty.eta_sigma_minutes
        > clean_sim.evaluations[idx_1100].uncertainty.eta_sigma_minutes
    )

    assert stale_sim.evaluations[idx_1100].fog_applied is False
    assert (
        stale_sim.evaluations[idx_1100].uncertainty
        == clean_sim.evaluations[idx_1100].uncertainty
    )
    assert other_sim.evaluations[idx_1100].fog_applied is False
    assert (
        other_sim.evaluations[idx_1100].uncertainty
        == clean_sim.evaluations[idx_1100].uncertainty
    )


def test_stale_and_missing_feed_handling() -> None:
    """STALE_FEED transitions to UNCERTAIN with age; MISSING_FEED returns empty updates and UNCERTAIN."""
    stale_sim = run_scenario_simulation(get_scenario("SCN-026"))
    assert len(stale_sim.eta_updates) > 0
    assert stale_sim.evaluations[-1].state == AlertState.UNCERTAIN
    assert stale_sim.evaluations[-1].is_stale is True

    missing_sim = run_scenario_simulation(get_scenario("SCN-030"))
    assert missing_sim.eta_updates == []
    assert all(ev.state == AlertState.UNCERTAIN for ev in missing_sim.evaluations)
    assert all(ev.miss_probability is None for ev in missing_sim.evaluations)


def test_actual_arrival_is_strictly_separated_from_eta_predictions() -> None:
    """Changing ground-truth actual arrival must never alter predicted ETA updates or alerts."""
    base = get_scenario("SCN-008")
    altered = base.model_copy(
        update={
            "ground_truth": ScenarioGroundTruth(
                actual_arrival=base.journey.scheduled_arrival - timedelta(minutes=10),
                actual_transfer_minutes=5.0,
                connection_missed=False,
                notes="Altered ground truth only",
            )
        }
    )
    sim_a = run_scenario_simulation(base)
    sim_b = run_scenario_simulation(altered)

    assert sim_a.eta_updates == sim_b.eta_updates
    assert [e.state for e in sim_a.evaluations] == [e.state for e in sim_b.evaluations]
    assert [e.miss_probability for e in sim_a.evaluations] == [
        e.miss_probability for e in sim_b.evaluations
    ]


def test_fog_catalog_loads_all_severity_levels() -> None:
    """fog_observations.json includes NONE, LIGHT, MODERATE, and DENSE observations."""
    catalog = load_fog_observations()
    severities = {obs.severity for obs in catalog.values()}
    assert {
        FogSeverity.NONE,
        FogSeverity.LIGHT,
        FogSeverity.MODERATE,
        FogSeverity.DENSE,
    }.issubset(severities)
