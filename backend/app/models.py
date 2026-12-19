"""Pydantic schemas and domain models for Fog-Mode-2."""

from datetime import datetime
from enum import Enum
from typing import Dict, List, Optional

from pydantic import BaseModel, Field, field_validator, model_validator


class HealthResponse(BaseModel):
    """Health check response model preserved from Stage 1."""

    status: str
    service: str
    stage: int
    simulated_data: bool


class AlertState(str, Enum):
    """Connection protection alert states."""

    SAFE = "SAFE"
    WATCH = "WATCH"
    WARNING = "WARNING"
    CRITICAL = "CRITICAL"
    UNCERTAIN = "UNCERTAIN"
    RECOVERED = "RECOVERED"


class ETATrend(str, Enum):
    """Trend derived from successive ETA observations."""

    RECOVERING = "RECOVERING"
    WORSENING = "WORSENING"
    STABLE = "STABLE"
    UNKNOWN = "UNKNOWN"


class FogSeverity(str, Enum):
    """Simulated winter fog intensity levels."""

    NONE = "NONE"
    LIGHT = "LIGHT"
    MODERATE = "MODERATE"
    DENSE = "DENSE"


def _require_utc_aware(dt: datetime, field_name: str) -> datetime:
    """Ensure timestamps are timezone-aware so time arithmetic is unambiguous."""
    if dt.tzinfo is None or dt.utcoffset() is None:
        raise ValueError(f"{field_name} must be timezone-aware (UTC recommended).")
    return dt


class ETAUpdate(BaseModel):
    """A single simulated railway ETA observation."""

    observed_at: datetime
    eta: datetime
    source: str = "simulated_feed"

    @field_validator("observed_at", "eta")
    @classmethod
    def validate_aware_datetimes(cls, value: datetime, info) -> datetime:
        return _require_utc_aware(value, info.field_name)


class FogObservation(BaseModel):
    """A simulated winter fog observation affecting a route or section."""

    observation_id: Optional[str] = None
    route_id: str = Field(min_length=1)
    observed_at: datetime
    severity: FogSeverity
    section_id: Optional[str] = None
    visibility_meters: Optional[float] = Field(default=None, ge=0.0)
    simulated: bool = True

    @field_validator("observed_at")
    @classmethod
    def validate_observed_at(cls, value: datetime) -> datetime:
        return _require_utc_aware(value, "observed_at")


class JourneyContext(BaseModel):
    """Passenger journey and transfer constraints for connection risk evaluation."""

    journey_id: str = Field(min_length=1)
    route_id: str = Field(min_length=1)
    incoming_train_id: str = Field(min_length=1)
    connecting_train_id: str = Field(min_length=1)
    scheduled_arrival: datetime
    connecting_departure: datetime
    min_transfer_minutes: float = Field(ge=0.0)
    max_transfer_minutes: float = Field(ge=0.0)
    safety_buffer_minutes: float = Field(ge=0.0)
    passenger_action_minutes: float = Field(ge=0.0)
    simulated: bool = True

    @field_validator("scheduled_arrival", "connecting_departure")
    @classmethod
    def validate_aware_datetimes(cls, value: datetime, info) -> datetime:
        return _require_utc_aware(value, info.field_name)

    @model_validator(mode="after")
    def validate_transfer_bounds(self) -> "JourneyContext":
        if self.max_transfer_minutes < self.min_transfer_minutes:
            raise ValueError(
                "max_transfer_minutes must be greater than or equal to min_transfer_minutes."
            )
        return self


def _default_fog_uncertainty_minutes() -> Dict[FogSeverity, float]:
    return {
        FogSeverity.NONE: 0.0,
        FogSeverity.LIGHT: 2.0,
        FogSeverity.MODERATE: 6.0,
        FogSeverity.DENSE: 12.0,
    }


class AlertEngineConfig(BaseModel):
    """Configurable thresholds and uncertainty parameters for the alert engine."""

    base_eta_uncertainty_minutes: float = Field(default=4.0, gt=0.0)
    horizon_uncertainty_per_hour_minutes: float = Field(default=2.0, ge=0.0)
    max_horizon_uncertainty_minutes: float = Field(default=8.0, ge=0.0)

    stale_threshold_minutes: float = Field(default=15.0, ge=0.0)
    stale_uncertain_threshold_minutes: float = Field(default=30.0, gt=0.0)
    stale_uncertainty_per_minute: float = Field(default=0.6, ge=0.0)
    max_stale_uncertainty_minutes: float = Field(default=20.0, ge=0.0)

    fog_max_age_minutes: float = Field(default=45.0, gt=0.0)
    fog_uncertainty_minutes: Dict[FogSeverity, float] = Field(
        default_factory=_default_fog_uncertainty_minutes
    )

    trend_window_updates: int = Field(default=3, ge=2)
    trend_stability_threshold_minutes: float = Field(default=2.0, ge=0.0)

    watch_probability_threshold: float = Field(default=0.15, ge=0.0, le=1.0)
    warning_probability_threshold: float = Field(default=0.40, ge=0.0, le=1.0)
    critical_probability_threshold: float = Field(default=0.75, ge=0.0, le=1.0)
    hysteresis_margin: float = Field(default=0.05, ge=0.0, le=0.25)

    early_warning_window_minutes: float = Field(default=60.0, ge=0.0)
    dedup_probability_delta: float = Field(default=0.02, ge=0.0, le=0.5)

    @model_validator(mode="after")
    def validate_thresholds(self) -> "AlertEngineConfig":
        if not (
            self.watch_probability_threshold
            < self.warning_probability_threshold
            < self.critical_probability_threshold
        ):
            raise ValueError(
                "Probability thresholds must satisfy watch < warning < critical."
            )
        if self.stale_uncertain_threshold_minutes < self.stale_threshold_minutes:
            raise ValueError(
                "stale_uncertain_threshold_minutes must be >= stale_threshold_minutes."
            )
        return self


class AlertSessionState(BaseModel):
    """State carried across successive evaluations for hysteresis and deduplication."""

    last_state: Optional[AlertState] = None
    last_notified_state: Optional[AlertState] = None
    last_miss_probability: Optional[float] = None
    had_active_warning: bool = False
    last_evaluated_at: Optional[datetime] = None

    @field_validator("last_evaluated_at")
    @classmethod
    def validate_last_evaluated_at(cls, value: Optional[datetime]) -> Optional[datetime]:
        if value is not None:
            return _require_utc_aware(value, "last_evaluated_at")
        return value


class UncertaintyBreakdown(BaseModel):
    """Component breakdown of ETA, transfer, stale, and fog uncertainty (minutes)."""

    base_sigma_minutes: float
    horizon_sigma_minutes: float
    stale_sigma_minutes: float
    fog_sigma_minutes: float
    eta_sigma_minutes: float
    transfer_sigma_minutes: float
    total_sigma_minutes: float


class AlertEvaluationResult(BaseModel):
    """Explainable output of a single connection-risk evaluation."""

    journey_id: str
    evaluation_time: datetime
    state: AlertState
    raw_state: AlertState
    should_notify: bool
    deduplicated: bool
    early_warning_suppressed: bool

    decision_deadline: datetime
    early_warning_start: datetime
    past_decision_deadline: bool

    miss_probability: Optional[float] = None
    latest_eta: Optional[datetime] = None
    last_update_at: Optional[datetime] = None
    last_update_age_minutes: Optional[float] = None
    is_stale: bool

    eta_trend: ETATrend
    scheduled_margin_minutes: Optional[float] = None
    required_margin_minutes: float
    expected_slack_minutes: Optional[float] = None

    active_fog_severity: FogSeverity
    fog_applied: bool
    uncertainty: Optional[UncertaintyBreakdown] = None

    reasons: List[str] = Field(default_factory=list)
    summary: str
    next_session_state: AlertSessionState
    simulated: bool = True


# ---------------------------------------------------------------------------
# Stage 3: Simulation & Evaluation Models
# ---------------------------------------------------------------------------


class ETAPattern(str, Enum):
    """Simulated train delay evolution patterns."""

    RECOVERING = "RECOVERING"
    WORSENING = "WORSENING"
    LATE_ONSET_DELAY = "LATE_ONSET_DELAY"
    STABLE = "STABLE"
    FLUCTUATING = "FLUCTUATING"
    STALE_FEED = "STALE_FEED"
    MISSING_FEED = "MISSING_FEED"


class ScenarioGroundTruth(BaseModel):
    """Ground-truth arrival and connection outcome kept strictly separate from ETAs."""

    actual_arrival: datetime
    actual_transfer_minutes: float = Field(ge=0.0)
    connection_missed: bool
    notes: str = ""

    @field_validator("actual_arrival")
    @classmethod
    def validate_actual_arrival(cls, value: datetime) -> datetime:
        return _require_utc_aware(value, "actual_arrival")


class SimulationParameters(BaseModel):
    """Deterministic parameters controlling simulated ETA generation."""

    simulation_start: datetime
    simulation_end: datetime
    update_interval_minutes: int = Field(default=10, ge=1, le=120)
    evaluation_interval_minutes: Optional[int] = Field(default=None, ge=1, le=120)
    seed: int = 42
    pattern: ETAPattern
    initial_delay_minutes: float = 0.0
    final_delay_minutes: float = 0.0
    onset_minutes_after_start: float = Field(default=30.0, ge=0.0)
    noise_std_minutes: float = Field(default=0.0, ge=0.0)
    feed_cutoff_minutes_after_start: Optional[float] = Field(default=None, ge=0.0)

    @field_validator("simulation_start", "simulation_end")
    @classmethod
    def validate_aware_bounds(cls, value: datetime, info) -> datetime:
        return _require_utc_aware(value, info.field_name)

    @model_validator(mode="after")
    def validate_window(self) -> "SimulationParameters":
        if self.simulation_end <= self.simulation_start:
            raise ValueError("simulation_end must be after simulation_start.")
        return self


class ScenarioDefinition(BaseModel):
    """A single reproducible simulated corridor scenario."""

    scenario_id: str = Field(min_length=1)
    title: str = Field(min_length=1)
    category: str = Field(min_length=1)
    description: str
    journey: JourneyContext
    simulation: SimulationParameters
    fog_observation_ids: List[str] = Field(default_factory=list)
    fog_observations: List[FogObservation] = Field(default_factory=list)
    ground_truth: ScenarioGroundTruth
    simulated: bool = True


class ScenarioSummary(BaseModel):
    """Lightweight summary returned when listing predefined scenarios."""

    scenario_id: str
    title: str
    category: str
    description: str
    route_id: str
    incoming_train_id: str
    connecting_train_id: str
    pattern: ETAPattern
    simulated: bool = True


class AlertTransition(BaseModel):
    """Recorded alert-state transition with explanation."""

    timestamp: datetime
    from_state: Optional[AlertState] = None
    to_state: AlertState
    should_notify: bool
    miss_probability: Optional[float] = None
    eta_trend: ETATrend
    explanation: str


class SimulationRunRequest(BaseModel):
    """Request payload for running a simulated scenario."""

    scenario_id: str = Field(min_length=1)
    update_interval_minutes: Optional[int] = Field(default=None, ge=1, le=120)
    seed: Optional[int] = None
    fog_severity_override: Optional[FogSeverity] = None
    incoming_train_id: Optional[str] = Field(default=None, min_length=1)
    connecting_train_id: Optional[str] = Field(default=None, min_length=1)
    min_transfer_minutes: Optional[float] = Field(default=None, ge=0.0)
    max_transfer_minutes: Optional[float] = Field(default=None, ge=0.0)
    safety_buffer_minutes: Optional[float] = Field(default=None, ge=0.0)
    passenger_action_minutes: Optional[float] = Field(default=None, ge=0.0)
    config: Optional[AlertEngineConfig] = None

    @model_validator(mode="after")
    def validate_optional_transfer_bounds(self) -> "SimulationRunRequest":
        if (
            self.min_transfer_minutes is not None
            and self.max_transfer_minutes is not None
            and self.max_transfer_minutes < self.min_transfer_minutes
        ):
            raise ValueError(
                "max_transfer_minutes must be greater than or equal to min_transfer_minutes."
            )
        return self


class SimulationRunResponse(BaseModel):
    """Full simulated timeline, fog observations, alert history, and ground truth."""

    scenario_id: str
    title: str
    category: str
    pattern: ETAPattern
    simulated: bool = True
    journey: JourneyContext
    decision_deadline: datetime
    eta_updates: List[ETAUpdate]
    fog_observations: List[FogObservation]
    evaluations: List[AlertEvaluationResult]
    alert_state_history: List[AlertTransition]
    ground_truth: ScenarioGroundTruth


class ScenarioApproachOutcome(BaseModel):
    """Per-scenario outcome for one alerting approach."""

    approach_name: str
    alert_issued: bool
    first_alert_time: Optional[datetime] = None
    lead_time_minutes: Optional[float] = None
    false_alert: bool
    missed_alert: bool
    actionable_alerts_fired: int
    duplicate_alerts: int
    recovery_recognized: bool
    final_state: Optional[str] = None


class ScenarioEvaluationResult(BaseModel):
    """Side-by-side comparison for one scenario across Fog Mode and baselines."""

    scenario_id: str
    title: str
    category: str
    connection_missed: bool
    decision_deadline: datetime
    actual_arrival: datetime
    connecting_departure: datetime
    fog_mode: ScenarioApproachOutcome
    baseline_a: ScenarioApproachOutcome
    baseline_b: ScenarioApproachOutcome


class ApproachMetrics(BaseModel):
    """Aggregate evaluation metrics for one alerting approach."""

    approach_name: str
    total_scenarios: int
    safe_connections: int
    missed_connections: int
    false_alerts: int
    false_alert_rate: float
    missed_connection_alerts: int
    missed_connection_alert_rate: float
    average_alert_lead_time_minutes: float
    alerted_scenarios_count: int
    duplicate_alert_count: int
    recovery_applicable_count: int
    recovery_recognized_count: int
    recovery_recognition_rate: float


class EvaluationRunRequest(BaseModel):
    """Request payload for running the Stage 3 evaluation harness."""

    scenario_ids: Optional[List[str]] = None
    baseline_a_delay_threshold_minutes: float = Field(default=10.0, ge=0.0)
    config: Optional[AlertEngineConfig] = None


class EvaluationSummaryComparison(BaseModel):
    """Metric definitions and scientific caveats accompanying evaluation results."""

    metric_definitions: Dict[str, str]
    notes: List[str]


class EvaluationRunResponse(BaseModel):
    """Side-by-side evaluation results across Fog Mode and both baselines."""

    total_scenarios: int
    simulated: bool = True
    fog_mode_metrics: ApproachMetrics
    baseline_a_metrics: ApproachMetrics
    baseline_b_metrics: ApproachMetrics
    per_scenario_results: List[ScenarioEvaluationResult]
    summary_comparison: EvaluationSummaryComparison


# ---------------------------------------------------------------------------
# Stage 4: Alternative Train Recovery Models
# ---------------------------------------------------------------------------


class ReservationStatus(str, Enum):
    """Simulated reservation availability statuses."""

    CONFIRMED = "CONFIRMED"
    RAC = "RAC"
    WAITLISTED = "WAITLISTED"
    UNAVAILABLE = "UNAVAILABLE"
    UNKNOWN = "UNKNOWN"


class RecoveryStatus(str, Enum):
    """Outcome state of the recovery engine."""

    ACTIVATED = "ACTIVATED"
    NOT_NEEDED = "NOT_NEEDED"
    NO_ALTERNATIVES = "NO_ALTERNATIVES"


class ScheduledTrainService(BaseModel):
    """Simulated train service loaded from trains.json."""

    train_id: str = Field(min_length=1)
    name: str = Field(min_length=1)
    route_id: str = Field(min_length=1)
    origin: str = Field(min_length=1)
    destination: str = Field(min_length=1)
    role: str = "alternative"
    scheduled_departure: datetime
    scheduled_arrival: datetime
    simulated: bool = True

    @field_validator("scheduled_departure", "scheduled_arrival")
    @classmethod
    def validate_aware_schedule(cls, value: datetime, info) -> datetime:
        return _require_utc_aware(value, info.field_name)


class ReservationRecord(BaseModel):
    """Simulated reservation status record loaded from reservations.json."""

    train_id: str = Field(min_length=1)
    status: ReservationStatus
    available_seats: Optional[int] = Field(default=None, ge=0)
    notes: str = ""
    simulated: bool = True


class AlternativeTrainService(BaseModel):
    """An alternative train recommendation toward the passenger's destination."""

    train_name: str
    train_number: str
    origin_station: str
    destination_station: str
    departure_time: datetime
    arrival_time: datetime
    journey_duration_minutes: int
    reservation_status: ReservationStatus
    bookable: bool
    availability_confirmed: bool
    suitability_explanation: str
    simulated: bool = True


class RecoveryOptionsRequest(BaseModel):
    """Request payload for finding next-three-services recovery options."""

    current_station: str = Field(min_length=1)
    destination: str = Field(min_length=1)
    current_simulated_time: datetime
    original_connecting_train_number: str = Field(min_length=1)
    original_connecting_departure: Optional[datetime] = None
    estimated_arrival: Optional[datetime] = None
    min_transfer_minutes: float = Field(default=0.0, ge=0.0)
    alert_state: Optional[AlertState] = None
    miss_probability: Optional[float] = Field(default=None, ge=0.0, le=1.0)

    @field_validator("current_simulated_time")
    @classmethod
    def validate_current_time(cls, value: datetime) -> datetime:
        return _require_utc_aware(value, "current_simulated_time")

    @field_validator("original_connecting_departure", "estimated_arrival")
    @classmethod
    def validate_optional_aware_times(
        cls, value: Optional[datetime], info
    ) -> Optional[datetime]:
        if value is not None:
            return _require_utc_aware(value, info.field_name)
        return value

    @model_validator(mode="after")
    def validate_stations_distinct(self) -> "RecoveryOptionsRequest":
        if self.current_station.strip().upper() == self.destination.strip().upper():
            raise ValueError("current_station and destination must be different.")
        return self


class RecoveryOptionsResponse(BaseModel):
    """Response payload for next-three-services recovery recommendations."""

    recovery_status: RecoveryStatus
    recovery_activated: bool
    activation_reason: str
    current_station: str
    destination: str
    current_simulated_time: datetime
    original_connecting_train_number: str
    alternatives_count: int
    alternatives: List[AlternativeTrainService] = Field(default_factory=list)
    unavailable_services: List[AlternativeTrainService] = Field(default_factory=list)
    booking_disclaimer: str
    message: str
    simulated: bool = True
