"""Deterministic train-update simulation and fog integration engine.

Generates reproducible simulated ETA timelines along the Delhi-Kanpur-Lucknow
corridor and feeds them alongside simulated fog observations into the Stage 2
decision-deadline alert engine without duplicating its uncertainty math.
"""

from __future__ import annotations

import json
import math
import random
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Sequence

from app.alert_engine import ConnectionAlertMonitor, compute_decision_deadline
from app.data_paths import resolve_data_dir
from app.models import (
    AlertEngineConfig,
    AlertEvaluationResult,
    AlertState,
    AlertTransition,
    ETAPattern,
    ETAUpdate,
    FogObservation,
    FogSeverity,
    ScenarioDefinition,
    ScenarioSummary,
    SimulationParameters,
    SimulationRunRequest,
    SimulationRunResponse,
)

DEFAULT_DATA_DIR = resolve_data_dir()


def load_fog_observations(
    data_dir: Path = DEFAULT_DATA_DIR,
) -> Dict[str, FogObservation]:
    """Load simulated fog observations keyed by observation_id."""
    fog_path = data_dir / "fog_observations.json"
    with fog_path.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)

    result: Dict[str, FogObservation] = {}
    for item in payload.get("observations", []):
        obs = FogObservation.model_validate(item)
        if obs.observation_id:
            result[obs.observation_id] = obs
    return result


def load_scenarios(
    data_dir: Path = DEFAULT_DATA_DIR,
) -> List[ScenarioDefinition]:
    """Load predefined simulated scenarios from scenarios.json."""
    scenarios_path = data_dir / "scenarios.json"
    with scenarios_path.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)

    return [
        ScenarioDefinition.model_validate(item)
        for item in payload.get("scenarios", [])
    ]


def list_scenario_summaries(
    data_dir: Path = DEFAULT_DATA_DIR,
) -> List[ScenarioSummary]:
    """Return lightweight metadata summaries for all simulated scenarios."""
    return [
        ScenarioSummary(
            scenario_id=s.scenario_id,
            title=s.title,
            category=s.category,
            description=s.description,
            route_id=s.journey.route_id,
            incoming_train_id=s.journey.incoming_train_id,
            connecting_train_id=s.journey.connecting_train_id,
            pattern=s.simulation.pattern,
            simulated=s.simulated,
        )
        for s in load_scenarios(data_dir=data_dir)
    ]


def get_scenario(
    scenario_id: str,
    data_dir: Path = DEFAULT_DATA_DIR,
) -> ScenarioDefinition:
    """Lookup a single scenario by ID, raising KeyError if not found."""
    for scenario in load_scenarios(data_dir=data_dir):
        if scenario.scenario_id == scenario_id:
            return scenario
    raise KeyError(f"Unknown scenario_id: {scenario_id}")


def resolve_scenario_fog_observations(
    scenario: ScenarioDefinition,
    fog_catalog: Optional[Dict[str, FogObservation]] = None,
    data_dir: Path = DEFAULT_DATA_DIR,
    severity_override: Optional[FogSeverity] = None,
) -> List[FogObservation]:
    """Resolve fog observations referenced by ID plus inline scenario entries."""
    catalog = fog_catalog if fog_catalog is not None else load_fog_observations(data_dir)
    observations: List[FogObservation] = []

    for obs_id in scenario.fog_observation_ids:
        if obs_id not in catalog:
            raise KeyError(
                f"Scenario {scenario.scenario_id} references unknown fog observation {obs_id}."
            )
        observations.append(catalog[obs_id])

    observations.extend(scenario.fog_observations)

    if severity_override is not None:
        return [
            FogObservation(
                observation_id="FOG-OVERRIDE",
                route_id=scenario.journey.route_id,
                observed_at=scenario.simulation.simulation_start,
                severity=severity_override,
                simulated=True,
            )
        ]

    return observations


def _compute_delay_at_progress(
    params: SimulationParameters,
    elapsed_minutes: float,
    total_minutes: float,
    rng: random.Random,
) -> float:
    """Compute simulated delay in minutes at a timeline point."""
    progress = min(1.0, max(0.0, elapsed_minutes / total_minutes))
    pattern = params.pattern

    if pattern in (ETAPattern.RECOVERING, ETAPattern.WORSENING, ETAPattern.STALE_FEED):
        base_delay = params.initial_delay_minutes + progress * (
            params.final_delay_minutes - params.initial_delay_minutes
        )
    elif pattern == ETAPattern.LATE_ONSET_DELAY:
        if elapsed_minutes <= params.onset_minutes_after_start:
            base_delay = params.initial_delay_minutes
        else:
            remaining = max(1.0, total_minutes - params.onset_minutes_after_start)
            ramp = min(
                1.0, (elapsed_minutes - params.onset_minutes_after_start) / remaining
            )
            base_delay = params.initial_delay_minutes + ramp * (
                params.final_delay_minutes - params.initial_delay_minutes
            )
    elif pattern == ETAPattern.STABLE:
        base_delay = params.initial_delay_minutes
    elif pattern == ETAPattern.FLUCTUATING:
        midpoint = 0.5 * (params.initial_delay_minutes + params.final_delay_minutes)
        amplitude = 0.5 * abs(params.final_delay_minutes - params.initial_delay_minutes)
        base_delay = midpoint + amplitude * math.sin(progress * 3.0 * math.pi)
    else:
        base_delay = params.initial_delay_minutes

    noise = rng.gauss(0.0, params.noise_std_minutes) if params.noise_std_minutes > 0.0 else 0.0
    return round(base_delay + noise, 2)


def generate_eta_updates(
    scenario: ScenarioDefinition,
    update_interval_minutes: Optional[int] = None,
    seed_override: Optional[int] = None,
) -> List[ETAUpdate]:
    """Generate chronologically ordered, reproducible simulated ETA updates.

    Actual arrival time in ``scenario.ground_truth`` is never read here so
    predictions remain strictly separated from evaluation ground truth.
    """
    params = scenario.simulation
    if params.pattern == ETAPattern.MISSING_FEED:
        return []

    interval = update_interval_minutes or params.update_interval_minutes
    seed = params.seed if seed_override is None else seed_override
    rng = random.Random(seed)

    total_minutes = (
        params.simulation_end - params.simulation_start
    ).total_seconds() / 60.0
    cutoff_minutes = params.feed_cutoff_minutes_after_start

    updates: List[ETAUpdate] = []
    current_time = params.simulation_start
    while current_time <= params.simulation_end:
        elapsed = (current_time - params.simulation_start).total_seconds() / 60.0
        if cutoff_minutes is not None and elapsed > cutoff_minutes:
            break

        delay_min = _compute_delay_at_progress(params, elapsed, total_minutes, rng)
        eta = scenario.journey.scheduled_arrival + timedelta(minutes=delay_min)
        updates.append(
            ETAUpdate(
                observed_at=current_time,
                eta=eta,
                source="simulated_corridor_feed",
            )
        )
        current_time += timedelta(minutes=interval)

    return updates


def generate_evaluation_timestamps(
    scenario: ScenarioDefinition,
    interval_minutes: Optional[int] = None,
) -> List[datetime]:
    """Build ordered evaluation ticks spanning the simulated journey timeline."""
    params = scenario.simulation
    step = interval_minutes or params.evaluation_interval_minutes or params.update_interval_minutes

    ticks: List[datetime] = []
    current = params.simulation_start
    while current <= params.simulation_end:
        ticks.append(current)
        current += timedelta(minutes=step)

    if ticks[-1] < params.simulation_end:
        ticks.append(params.simulation_end)

    return ticks


def _extract_transitions(
    evaluations: Sequence[AlertEvaluationResult],
) -> List[AlertTransition]:
    """Collect initial non-SAFE state and all subsequent state transitions."""
    transitions: List[AlertTransition] = []
    prev_state: Optional[AlertState] = None

    for ev in evaluations:
        if prev_state is None:
            if ev.state != AlertState.SAFE:
                transitions.append(
                    AlertTransition(
                        timestamp=ev.evaluation_time,
                        from_state=None,
                        to_state=ev.state,
                        should_notify=ev.should_notify,
                        miss_probability=ev.miss_probability,
                        eta_trend=ev.eta_trend,
                        explanation=" ".join(ev.reasons),
                    )
                )
        elif ev.state != prev_state:
            transitions.append(
                AlertTransition(
                    timestamp=ev.evaluation_time,
                    from_state=prev_state,
                    to_state=ev.state,
                    should_notify=ev.should_notify,
                    miss_probability=ev.miss_probability,
                    eta_trend=ev.eta_trend,
                    explanation=" ".join(ev.reasons),
                )
            )
        prev_state = ev.state

    return transitions


def run_scenario_simulation(
    scenario: ScenarioDefinition,
    *,
    fog_observations: Optional[Sequence[FogObservation]] = None,
    update_interval_minutes: Optional[int] = None,
    seed_override: Optional[int] = None,
    fog_severity_override: Optional[FogSeverity] = None,
    config: Optional[AlertEngineConfig] = None,
    data_dir: Path = DEFAULT_DATA_DIR,
) -> SimulationRunResponse:
    """Execute a full timeline simulation of a scenario using the Stage 2 alert engine."""
    resolved_fog = (
        list(fog_observations)
        if fog_observations is not None
        else resolve_scenario_fog_observations(
            scenario,
            data_dir=data_dir,
            severity_override=fog_severity_override,
        )
    )
    eta_updates = generate_eta_updates(
        scenario,
        update_interval_minutes=update_interval_minutes,
        seed_override=seed_override,
    )
    eval_ticks = generate_evaluation_timestamps(
        scenario, interval_minutes=update_interval_minutes
    )

    monitor = ConnectionAlertMonitor(config=config)
    evaluations: List[AlertEvaluationResult] = []
    for tick in eval_ticks:
        # Causal slice: alert engine only sees updates observed up to `tick`.
        visible_updates = [u for u in eta_updates if u.observed_at <= tick]
        result = monitor.evaluate(
            journey=scenario.journey,
            eta_updates=visible_updates,
            fog_observations=resolved_fog,
            evaluation_time=tick,
        )
        evaluations.append(result)

    transitions = _extract_transitions(evaluations)
    deadline = compute_decision_deadline(scenario.journey)

    return SimulationRunResponse(
        scenario_id=scenario.scenario_id,
        title=scenario.title,
        category=scenario.category,
        pattern=scenario.simulation.pattern,
        simulated=scenario.simulated,
        journey=scenario.journey,
        decision_deadline=deadline,
        eta_updates=eta_updates,
        fog_observations=resolved_fog,
        evaluations=evaluations,
        alert_state_history=transitions,
        ground_truth=scenario.ground_truth,
    )


def run_simulation_request(
    request: SimulationRunRequest,
    data_dir: Path = DEFAULT_DATA_DIR,
) -> SimulationRunResponse:
    """Execute a SimulationRunRequest loaded from the scenario dataset."""
    scenario = get_scenario(request.scenario_id, data_dir=data_dir)
    return run_scenario_simulation(
        scenario,
        update_interval_minutes=request.update_interval_minutes,
        seed_override=request.seed,
        fog_severity_override=request.fog_severity_override,
        config=request.config,
        data_dir=data_dir,
    )
