"""Deterministic evaluation harness comparing Fog Mode against two baselines.

Runs simulated journeys from the scenario catalog through:
1. Fog Mode (Stage 2 decision-deadline + uncertainty-aware alert engine)
2. Baseline A (fixed delay threshold > 10 minutes)
3. Baseline B (ETA exceeds connecting train's scheduled departure)

Actual arrival time in ``scenario.ground_truth`` is kept strictly separate from
all three alerting approaches and is used only to score connection outcomes.
"""

from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Sequence

from app.models import (
    AlertEngineConfig,
    AlertState,
    ApproachMetrics,
    ETAUpdate,
    EvaluationRunRequest,
    EvaluationRunResponse,
    EvaluationSummaryComparison,
    ScenarioApproachOutcome,
    ScenarioDefinition,
    ScenarioEvaluationResult,
)
from app.simulation_engine import (
    DEFAULT_DATA_DIR,
    generate_evaluation_timestamps,
    load_fog_observations,
    load_scenarios,
    run_scenario_simulation,
)

METRIC_DEFINITIONS: Dict[str, str] = {
    "false_alert_rate": (
        "Fraction of connection-made scenarios in which at least one actionable "
        "alert was issued (false_alerts / safe_connections)."
    ),
    "missed_connection_alert_rate": (
        "Fraction of missed-connection scenarios in which no useful actionable alert "
        "was issued before the connecting departure (missed_alerts / missed_connections)."
    ),
    "average_alert_lead_time_minutes": (
        "Mean time in minutes between the first actionable alert and the connecting "
        "train's scheduled departure across scenarios where an alert fired."
    ),
    "duplicate_alert_count": (
        "Total repeat actionable alerts emitted after an initial alert was already "
        "issued for the same unresolved risk episode (excluding severity escalations)."
    ),
    "recovery_recognition_rate": (
        "Fraction of alerted, connection-made scenarios in which the system explicitly "
        "recognized recovery via a RECOVERED state."
    ),
}


def evaluate_baseline_a_tick(
    scheduled_arrival: datetime,
    visible_updates: Sequence[ETAUpdate],
    delay_threshold_minutes: float = 10.0,
) -> bool:
    """Baseline A: alert when reported delay exceeds ``delay_threshold_minutes``."""
    if not visible_updates:
        return False
    latest_eta = visible_updates[-1].eta
    delay_minutes = (latest_eta - scheduled_arrival).total_seconds() / 60.0
    return delay_minutes > delay_threshold_minutes


def evaluate_baseline_b_tick(
    connecting_departure: datetime,
    visible_updates: Sequence[ETAUpdate],
) -> bool:
    """Baseline B: alert only when estimated arrival exceeds connecting departure."""
    if not visible_updates:
        return False
    latest_eta = visible_updates[-1].eta
    return latest_eta > connecting_departure


def _score_baseline_scenario(
    approach_name: str,
    scenario: ScenarioDefinition,
    eta_updates: Sequence[ETAUpdate],
    eval_ticks: Sequence[datetime],
    *,
    delay_threshold_minutes: float = 10.0,
    use_baseline_b: bool = False,
) -> ScenarioApproachOutcome:
    """Run a conventional stateless baseline across the causal timeline."""
    actionable_fired = 0
    duplicate_alerts = 0
    first_alert_time: Optional[datetime] = None
    last_tick_alerting = False

    for tick in eval_ticks:
        visible = [u for u in eta_updates if u.observed_at <= tick]
        if use_baseline_b:
            alerting = evaluate_baseline_b_tick(
                scenario.journey.connecting_departure, visible
            )
        else:
            alerting = evaluate_baseline_a_tick(
                scenario.journey.scheduled_arrival,
                visible,
                delay_threshold_minutes=delay_threshold_minutes,
            )

        if alerting:
            actionable_fired += 1
            if first_alert_time is None:
                first_alert_time = tick
            else:
                duplicate_alerts += 1
        last_tick_alerting = alerting

    alert_issued = first_alert_time is not None
    missed = scenario.ground_truth.connection_missed
    dep = scenario.journey.connecting_departure

    lead_time = (
        round((dep - first_alert_time).total_seconds() / 60.0, 2)
        if first_alert_time is not None
        else None
    )
    false_alert = alert_issued and (not missed)
    missed_alert = missed and ((not alert_issued) or (first_alert_time >= dep))

    return ScenarioApproachOutcome(
        approach_name=approach_name,
        alert_issued=alert_issued,
        first_alert_time=first_alert_time,
        lead_time_minutes=lead_time,
        false_alert=false_alert,
        missed_alert=missed_alert,
        actionable_alerts_fired=actionable_fired,
        duplicate_alerts=duplicate_alerts,
        recovery_recognized=False,
        final_state="ALERT" if last_tick_alerting else "NO_ALERT",
    )


def _score_fog_mode_scenario(
    scenario: ScenarioDefinition,
    *,
    fog_catalog,
    config: Optional[AlertEngineConfig],
    data_dir: Path,
) -> tuple[ScenarioApproachOutcome, List[ETAUpdate], List[datetime], datetime]:
    """Run Fog Mode simulation and summarize scenario outcome."""
    from app.simulation_engine import resolve_scenario_fog_observations

    fog_obs = resolve_scenario_fog_observations(
        scenario, fog_catalog=fog_catalog, data_dir=data_dir
    )
    sim = run_scenario_simulation(
        scenario,
        fog_observations=fog_obs,
        config=config,
        data_dir=data_dir,
    )

    actionable_states = {AlertState.WARNING, AlertState.CRITICAL}

    actionable_fired = 0
    duplicate_alerts = 0
    first_alert_time: Optional[datetime] = None
    notified_states_since_recovery: set[AlertState] = set()
    recovery_recognized = False

    for ev in sim.evaluations:
        if ev.state == AlertState.RECOVERED:
            recovery_recognized = True
            notified_states_since_recovery.clear()

        if ev.should_notify and ev.state in actionable_states:
            actionable_fired += 1
            if first_alert_time is None:
                first_alert_time = ev.evaluation_time
            if ev.state in notified_states_since_recovery:
                duplicate_alerts += 1
            notified_states_since_recovery.add(ev.state)

    alert_issued = first_alert_time is not None
    missed = scenario.ground_truth.connection_missed
    dep = scenario.journey.connecting_departure

    lead_time = (
        round((dep - first_alert_time).total_seconds() / 60.0, 2)
        if first_alert_time is not None
        else None
    )
    false_alert = alert_issued and (not missed)
    missed_alert = missed and ((not alert_issued) or (first_alert_time >= dep))
    final_state = sim.evaluations[-1].state.value if sim.evaluations else None

    outcome = ScenarioApproachOutcome(
        approach_name="Fog Mode",
        alert_issued=alert_issued,
        first_alert_time=first_alert_time,
        lead_time_minutes=lead_time,
        false_alert=false_alert,
        missed_alert=missed_alert,
        actionable_alerts_fired=actionable_fired,
        duplicate_alerts=duplicate_alerts,
        recovery_recognized=recovery_recognized,
        final_state=final_state,
    )
    eval_ticks = [ev.evaluation_time for ev in sim.evaluations]
    return outcome, sim.eta_updates, eval_ticks, sim.decision_deadline


def aggregate_approach_metrics(
    approach_name: str,
    scenario_outcomes: Sequence[tuple[bool, ScenarioApproachOutcome]],
) -> ApproachMetrics:
    """Aggregate per-scenario outcomes into the five required evaluation metrics."""
    total = len(scenario_outcomes)
    safe_connections = sum(1 for missed, _ in scenario_outcomes if not missed)
    missed_connections = sum(1 for missed, _ in scenario_outcomes if missed)

    false_alerts = sum(1 for _, out in scenario_outcomes if out.false_alert)
    missed_alerts = sum(1 for _, out in scenario_outcomes if out.missed_alert)
    duplicate_count = sum(out.duplicate_alerts for _, out in scenario_outcomes)

    lead_times = [
        out.lead_time_minutes
        for _, out in scenario_outcomes
        if out.lead_time_minutes is not None
    ]
    avg_lead = round(sum(lead_times) / len(lead_times), 2) if lead_times else 0.0

    recovery_applicable = sum(
        1 for missed, out in scenario_outcomes if (not missed) and out.alert_issued
    )
    recovery_recognized = sum(
        1
        for missed, out in scenario_outcomes
        if (not missed) and out.alert_issued and out.recovery_recognized
    )

    return ApproachMetrics(
        approach_name=approach_name,
        total_scenarios=total,
        safe_connections=safe_connections,
        missed_connections=missed_connections,
        false_alerts=false_alerts,
        false_alert_rate=(
            round(false_alerts / safe_connections, 4) if safe_connections > 0 else 0.0
        ),
        missed_connection_alerts=missed_alerts,
        missed_connection_alert_rate=(
            round(missed_alerts / missed_connections, 4)
            if missed_connections > 0
            else 0.0
        ),
        average_alert_lead_time_minutes=avg_lead,
        alerted_scenarios_count=len(lead_times),
        duplicate_alert_count=duplicate_count,
        recovery_applicable_count=recovery_applicable,
        recovery_recognized_count=recovery_recognized,
        recovery_recognition_rate=(
            round(recovery_recognized / recovery_applicable, 4)
            if recovery_applicable > 0
            else 0.0
        ),
    )


def evaluate_scenarios(
    scenarios: Optional[Sequence[ScenarioDefinition]] = None,
    *,
    request: Optional[EvaluationRunRequest] = None,
    data_dir: Path = DEFAULT_DATA_DIR,
) -> EvaluationRunResponse:
    """Evaluate Fog Mode, Baseline A, and Baseline B on identical scenarios."""
    req = request or EvaluationRunRequest()
    loaded = list(scenarios) if scenarios is not None else load_scenarios(data_dir)
    if req.scenario_ids is not None:
        id_set = set(req.scenario_ids)
        loaded = [s for s in loaded if s.scenario_id in id_set]

    fog_catalog = load_fog_observations(data_dir)
    per_scenario: List[ScenarioEvaluationResult] = []
    fog_pairs: List[tuple[bool, ScenarioApproachOutcome]] = []
    base_a_pairs: List[tuple[bool, ScenarioApproachOutcome]] = []
    base_b_pairs: List[tuple[bool, ScenarioApproachOutcome]] = []

    for scenario in loaded:
        fog_out, eta_updates, eval_ticks, deadline = _score_fog_mode_scenario(
            scenario,
            fog_catalog=fog_catalog,
            config=req.config,
            data_dir=data_dir,
        )
        if not eval_ticks:
            eval_ticks = generate_evaluation_timestamps(scenario)

        base_a_out = _score_baseline_scenario(
            f"Baseline A (Delay > {req.baseline_a_delay_threshold_minutes:.0f}m)",
            scenario,
            eta_updates,
            eval_ticks,
            delay_threshold_minutes=req.baseline_a_delay_threshold_minutes,
            use_baseline_b=False,
        )
        base_b_out = _score_baseline_scenario(
            "Baseline B (ETA > Departure)",
            scenario,
            eta_updates,
            eval_ticks,
            use_baseline_b=True,
        )

        missed = scenario.ground_truth.connection_missed
        fog_pairs.append((missed, fog_out))
        base_a_pairs.append((missed, base_a_out))
        base_b_pairs.append((missed, base_b_out))

        per_scenario.append(
            ScenarioEvaluationResult(
                scenario_id=scenario.scenario_id,
                title=scenario.title,
                category=scenario.category,
                connection_missed=missed,
                decision_deadline=deadline,
                actual_arrival=scenario.ground_truth.actual_arrival,
                connecting_departure=scenario.journey.connecting_departure,
                fog_mode=fog_out,
                baseline_a=base_a_out,
                baseline_b=base_b_out,
            )
        )

    fog_metrics = aggregate_approach_metrics("Fog Mode", fog_pairs)
    base_a_metrics = aggregate_approach_metrics(
        f"Baseline A (Delay > {req.baseline_a_delay_threshold_minutes:.0f}m)",
        base_a_pairs,
    )
    base_b_metrics = aggregate_approach_metrics(
        "Baseline B (ETA > Departure)", base_b_pairs
    )

    summary = EvaluationSummaryComparison(
        metric_definitions=METRIC_DEFINITIONS,
        notes=[
            "All ETA updates, fog observations, train schedules, and ground-truth arrivals are simulated on the Delhi-Kanpur-Lucknow corridor.",
            "All three approaches receive identical causal ETA sequences and are scored against identical ground-truth connection outcomes.",
            "Results over ~50 synthetic scenarios illustrate decision-deadline behavior and do not constitute statistical proof of real-world operational superiority.",
        ],
    )

    return EvaluationRunResponse(
        total_scenarios=len(per_scenario),
        simulated=True,
        fog_mode_metrics=fog_metrics,
        baseline_a_metrics=base_a_metrics,
        baseline_b_metrics=base_b_metrics,
        per_scenario_results=per_scenario,
        summary_comparison=summary,
    )
