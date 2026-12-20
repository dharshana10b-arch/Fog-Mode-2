"""FastAPI application entrypoint for Fog-Mode-2."""

import os
from typing import List, Optional

from fastapi import Body, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.auth import resolve_passenger_id
from app.evaluation_engine import evaluate_scenarios
from app.journeys_store import (
    SavedJourneyPayload,
    StoredJourney,
    get_journey_store,
)
from app.models import (
    EvaluationRunRequest,
    EvaluationRunResponse,
    HealthResponse,
    RecoveryOptionsRequest,
    RecoveryOptionsResponse,
    ScenarioSummary,
    SimulationRunRequest,
    SimulationRunResponse,
)
from app.rail_network import find_alternatives, get_train, search_stations
from app.recovery_engine import find_recovery_options
from app.simulation_engine import (
    get_scenario,
    list_scenario_summaries,
    run_scenario_simulation,
)

app = FastAPI(
    title="Fog-Mode-2 API",
    description=(
        "Uncertainty-aware railway connection protection system. "
        "All demo train, weather, ETA, and reservation data are simulated."
    ),
    version="0.1.0",
)

cors_origins_env = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)
cors_origins = [origin.strip() for origin in cors_origins_env.split(",") if origin.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health_check() -> HealthResponse:
    """Basic health endpoint confirming the FastAPI backend is running."""
    return HealthResponse(
        status="ok",
        service="fog-mode-2-backend",
        stage=1,
        simulated_data=True,
    )


@app.get(
    "/simulation/scenarios",
    response_model=List[ScenarioSummary],
    tags=["simulation"],
)
def get_simulation_scenarios() -> List[ScenarioSummary]:
    """List predefined simulated Delhi-Kanpur-Lucknow corridor scenarios."""
    return list_scenario_summaries()


@app.post(
    "/simulation/run",
    response_model=SimulationRunResponse,
    tags=["simulation"],
)
def run_simulation(request: SimulationRunRequest) -> SimulationRunResponse:
    """Run a single simulated scenario and return ETAs, fog, and alert timeline."""
    try:
        scenario = get_scenario(request.scenario_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    journey_updates = {}
    if request.incoming_train_id is not None:
        journey_updates["incoming_train_id"] = request.incoming_train_id
    if request.connecting_train_id is not None:
        journey_updates["connecting_train_id"] = request.connecting_train_id
    if request.min_transfer_minutes is not None:
        journey_updates["min_transfer_minutes"] = request.min_transfer_minutes
    if request.max_transfer_minutes is not None:
        journey_updates["max_transfer_minutes"] = request.max_transfer_minutes
    if request.safety_buffer_minutes is not None:
        journey_updates["safety_buffer_minutes"] = request.safety_buffer_minutes
    if request.passenger_action_minutes is not None:
        journey_updates["passenger_action_minutes"] = request.passenger_action_minutes

    if journey_updates:
        merged_journey = scenario.journey.model_dump()
        merged_journey.update(journey_updates)
        try:
            validated_journey = scenario.journey.__class__.model_validate(merged_journey)
        except Exception as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        scenario = scenario.model_copy(update={"journey": validated_journey})

    return run_scenario_simulation(
        scenario,
        update_interval_minutes=request.update_interval_minutes,
        seed_override=request.seed,
        fog_severity_override=request.fog_severity_override,
        config=request.config,
    )


@app.post(
    "/evaluation/run",
    response_model=EvaluationRunResponse,
    tags=["evaluation"],
)
def run_evaluation(
    request: Optional[EvaluationRunRequest] = Body(default=None),
) -> EvaluationRunResponse:
    """Evaluate Fog Mode against Baseline A and Baseline B across scenarios."""
    return evaluate_scenarios(request=request)


@app.post(
    "/recovery/options",
    response_model=RecoveryOptionsResponse,
    tags=["recovery"],
)
def get_recovery_options(
    request: RecoveryOptionsRequest,
) -> RecoveryOptionsResponse:
    """Return up to the next three alternative trains when connection recovery is needed."""
    return find_recovery_options(request)


@app.post(
    "/journeys",
    response_model=StoredJourney,
    status_code=201,
    tags=["journeys"],
)
def create_journey(
    payload: SavedJourneyPayload,
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    x_passenger_id: Optional[str] = Header(default=None, alias="X-Passenger-Id"),
) -> StoredJourney:
    """Save a passenger journey (DynamoDB when FOGMODE_TABLE is set, else in-memory)."""
    passenger_id = resolve_passenger_id(authorization, x_passenger_id)
    return get_journey_store().create(passenger_id, payload)


@app.get(
    "/journeys",
    response_model=List[StoredJourney],
    tags=["journeys"],
)
def list_journeys(
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    x_passenger_id: Optional[str] = Header(default=None, alias="X-Passenger-Id"),
) -> List[StoredJourney]:
    """List saved journeys for the current passenger."""
    passenger_id = resolve_passenger_id(authorization, x_passenger_id)
    return get_journey_store().list_for_passenger(passenger_id)


@app.delete(
    "/journeys/{journey_id}",
    status_code=204,
    tags=["journeys"],
)
def delete_journey(
    journey_id: str,
    authorization: Optional[str] = Header(default=None, alias="Authorization"),
    x_passenger_id: Optional[str] = Header(default=None, alias="X-Passenger-Id"),
) -> Response:
    """Delete a saved journey for the current passenger."""
    passenger_id = resolve_passenger_id(authorization, x_passenger_id)
    deleted = get_journey_store().delete(passenger_id, journey_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Journey not found: {journey_id}")
    return Response(status_code=204)


# ---------------------------------------------------------------------------
# CC0 Indian Railways Network Index Endpoints
# ---------------------------------------------------------------------------


class NetworkRecoveryRequest(BaseModel):
    """Request payload for CC0 network-wide direct and 1-change alternatives."""

    from_station: str = Field(min_length=1)
    to_station: str = Field(min_length=1)
    earliest_departure: str = Field(min_length=1)
    planned_arrival: Optional[str] = None
    max_results: int = Field(default=8, ge=1, le=30)


@app.get("/stations", tags=["network"])
def lookup_stations(
    response: Response,
    q: str = Query(default="", description="Station code or name prefix"),
    limit: int = Query(default=10, ge=1, le=50),
):
    """Search CC0 Indian Railways stations by code or name prefix."""
    response.headers["Cache-Control"] = "public, max-age=86400"
    return search_stations(q=q, limit=limit)


@app.get("/trains/{number}", tags=["network"])
def lookup_train(number: str, response: Response):
    """Return ordered timetable stops for a CC0 train number."""
    train = get_train(number)
    if train is None:
        raise HTTPException(status_code=404, detail=f"Train not found: {number}")
    response.headers["Cache-Control"] = "public, max-age=86400"
    return train


@app.post("/recovery/network", tags=["network"])
def get_network_recovery(request: NetworkRecoveryRequest):
    """Return direct and 1-change alternatives from the CC0 timetable index.

    Seat availability is not present in the CC0 timetable dataset, so every
    returned option carries ``reservation_status = "UNKNOWN"``.
    """
    options = find_alternatives(
        from_station=request.from_station,
        to_station=request.to_station,
        earliest_departure=request.earliest_departure,
        max_results=request.max_results,
        planned_arrival=request.planned_arrival,
    )
    return {
        "from_station": request.from_station.strip().upper(),
        "to_station": request.to_station.strip().upper(),
        "earliest_departure": request.earliest_departure.strip(),
        "planned_arrival": request.planned_arrival,
        "count": len(options),
        "options": options,
        "source": "datameet/railways (CC0)",
    }
