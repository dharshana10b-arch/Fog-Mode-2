"""Next-three-services alternative train recovery engine.

Activates only when the original connecting train has departed before the
passenger can reach it or when the alert engine indicates the connection is
no longer practically achievable. All schedules and reservation availability
records are simulated.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

from app.data_paths import resolve_data_dir
from app.models import (
    AlertState,
    AlternativeTrainService,
    RecoveryOptionsRequest,
    RecoveryOptionsResponse,
    RecoveryStatus,
    ReservationRecord,
    ReservationStatus,
    ScheduledTrainService,
)

DEFAULT_DATA_DIR = resolve_data_dir()

SEPARATE_BOOKING_DISCLAIMER = (
    "Alternative reserved train services generally require a separate valid booking "
    "or an authorised railway arrangement. Your original ticket does not "
    "automatically permit travel on another reserved train."
)

MAX_RECOVERY_ALTERNATIVES = 3


def load_scheduled_trains(
    data_dir: Path = DEFAULT_DATA_DIR,
) -> List[ScheduledTrainService]:
    """Load simulated train services from trains.json."""
    trains_path = data_dir / "trains.json"
    with trains_path.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)
    return [
        ScheduledTrainService.model_validate(item)
        for item in payload.get("trains", [])
    ]


def load_reservations(
    data_dir: Path = DEFAULT_DATA_DIR,
) -> Dict[str, ReservationRecord]:
    """Load simulated reservation records keyed by train_id."""
    res_path = data_dir / "reservations.json"
    with res_path.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)
    records: Dict[str, ReservationRecord] = {}
    for item in payload.get("reservations", []):
        rec = ReservationRecord.model_validate(item)
        records[rec.train_id.strip().upper()] = rec
    return records


def _determine_activation(
    request: RecoveryOptionsRequest,
    trains: Sequence[ScheduledTrainService],
    critical_miss_threshold: float = 0.75,
) -> Tuple[bool, str]:
    """Determine whether recovery should activate based on missed/unachievable connection rules."""
    orig_id = request.original_connecting_train_number.strip().upper()
    matched_original = next(
        (t for t in trains if t.train_id.strip().upper() == orig_id), None
    )
    connecting_dep = request.original_connecting_departure or (
        matched_original.scheduled_departure if matched_original is not None else None
    )

    if connecting_dep is not None and request.current_simulated_time >= connecting_dep:
        return (
            True,
            f"Original connecting train {request.original_connecting_train_number} "
            f"departed at {connecting_dep.isoformat()} before current simulated time.",
        )

    if (
        connecting_dep is not None
        and request.estimated_arrival is not None
        and (
            request.estimated_arrival
            + timedelta(minutes=request.min_transfer_minutes)
        )
        > connecting_dep
    ):
        earliest_platform_arrival = request.estimated_arrival + timedelta(
            minutes=request.min_transfer_minutes
        )
        return (
            True,
            f"Estimated arrival plus {request.min_transfer_minutes:.0f} min transfer "
            f"({earliest_platform_arrival.isoformat()}) exceeds original connecting "
            f"departure ({connecting_dep.isoformat()}).",
        )

    if request.alert_state == AlertState.CRITICAL:
        return (
            True,
            "Alert engine state is CRITICAL; the original connection is no longer practically achievable.",
        )

    if (
        request.miss_probability is not None
        and request.miss_probability >= critical_miss_threshold
    ):
        return (
            True,
            f"Connection miss probability ({request.miss_probability * 100:.1f}%) reached "
            "the recovery activation threshold.",
        )

    if request.alert_state == AlertState.UNCERTAIN:
        return (
            False,
            "Connection status is UNCERTAIN due to stale or missing updates; recovery is not activated automatically.",
        )

    return (
        False,
        "Original connection remains achievable; alternative recovery services are not required.",
    )


def _build_service_option(
    train: ScheduledTrainService,
    reservation: Optional[ReservationRecord],
    current_time: datetime,
) -> AlternativeTrainService:
    """Create a typed AlternativeTrainService with explicit availability semantics."""
    status = reservation.status if reservation is not None else ReservationStatus.UNKNOWN
    wait_minutes = int((train.scheduled_departure - current_time).total_seconds() // 60)
    duration_minutes = int(
        (train.scheduled_arrival - train.scheduled_departure).total_seconds() // 60
    )

    if status == ReservationStatus.CONFIRMED:
        bookable = True
        confirmed = True
        seats_note = (
            f" ({reservation.available_seats} simulated seats)"
            if reservation and reservation.available_seats is not None
            else ""
        )
        avail_msg = f"Confirmed seats available{seats_note}."
    elif status == ReservationStatus.RAC:
        bookable = True
        confirmed = False
        avail_msg = (
            "RAC availability (boarding permitted; full berth subject to chart confirmation)."
        )
    elif status == ReservationStatus.WAITLISTED:
        bookable = True
        confirmed = False
        avail_msg = (
            "WAITLISTED only; seat confirmation is NOT guaranteed."
        )
    elif status == ReservationStatus.UNAVAILABLE:
        bookable = False
        confirmed = False
        avail_msg = "UNAVAILABLE (sold out or closed; cannot be recommended as bookable)."
    else:
        bookable = False
        confirmed = False
        avail_msg = (
            "Availability UNKNOWN; do not assume seats are available without checking reservation systems."
        )

    explanation = (
        f"Departs {train.origin} for {train.destination} in {wait_minutes} min "
        f"(journey {duration_minutes} min). {avail_msg}"
    )

    return AlternativeTrainService(
        train_name=train.name,
        train_number=train.train_id,
        origin_station=train.origin,
        destination_station=train.destination,
        departure_time=train.scheduled_departure,
        arrival_time=train.scheduled_arrival,
        journey_duration_minutes=duration_minutes,
        reservation_status=status,
        bookable=bookable,
        availability_confirmed=confirmed,
        suitability_explanation=explanation,
        simulated=train.simulated,
    )


def find_recovery_options(
    request: RecoveryOptionsRequest,
    *,
    trains: Optional[Sequence[ScheduledTrainService]] = None,
    reservations: Optional[Dict[str, ReservationRecord]] = None,
    data_dir: Path = DEFAULT_DATA_DIR,
    max_alternatives: int = MAX_RECOVERY_ALTERNATIVES,
) -> RecoveryOptionsResponse:
    """Identify up to the next three suitable alternative train services."""
    train_list = list(trains) if trains is not None else load_scheduled_trains(data_dir)
    res_map = (
        dict(reservations) if reservations is not None else load_reservations(data_dir)
    )

    activated, activation_reason = _determine_activation(request, train_list)
    if not activated:
        return RecoveryOptionsResponse(
            recovery_status=RecoveryStatus.NOT_NEEDED,
            recovery_activated=False,
            activation_reason=activation_reason,
            current_station=request.current_station.strip().upper(),
            destination=request.destination.strip().upper(),
            current_simulated_time=request.current_simulated_time,
            original_connecting_train_number=request.original_connecting_train_number,
            alternatives_count=0,
            alternatives=[],
            unavailable_services=[],
            booking_disclaimer=SEPARATE_BOOKING_DISCLAIMER,
            message=activation_reason,
            simulated=True,
        )

    origin = request.current_station.strip().upper()
    dest = request.destination.strip().upper()
    orig_train_id = request.original_connecting_train_number.strip().upper()

    matching = [
        t
        for t in train_list
        if t.origin.strip().upper() == origin
        and t.destination.strip().upper() == dest
        and t.train_id.strip().upper() != orig_train_id
        and t.scheduled_departure > request.current_simulated_time
    ]
    matching.sort(key=lambda t: (t.scheduled_departure, t.train_id))

    suitable: List[AlternativeTrainService] = []
    unavailable: List[AlternativeTrainService] = []

    for train in matching:
        rec = res_map.get(train.train_id.strip().upper())
        option = _build_service_option(train, rec, request.current_simulated_time)
        if option.reservation_status == ReservationStatus.UNAVAILABLE:
            unavailable.append(option)
            continue
        if len(suitable) < max_alternatives:
            suitable.append(option)

    if not suitable:
        if unavailable:
            msg = (
                f"No bookable alternative services found from {origin} to {dest} after "
                f"{request.current_simulated_time.isoformat()} "
                f"({len(unavailable)} later service(s) marked UNAVAILABLE)."
            )
        else:
            msg = (
                f"No remaining alternative services found from {origin} to {dest} after "
                f"{request.current_simulated_time.isoformat()}."
            )
        return RecoveryOptionsResponse(
            recovery_status=RecoveryStatus.NO_ALTERNATIVES,
            recovery_activated=True,
            activation_reason=activation_reason,
            current_station=origin,
            destination=dest,
            current_simulated_time=request.current_simulated_time,
            original_connecting_train_number=request.original_connecting_train_number,
            alternatives_count=0,
            alternatives=[],
            unavailable_services=unavailable,
            booking_disclaimer=SEPARATE_BOOKING_DISCLAIMER,
            message=msg,
            simulated=True,
        )

    next_dep = suitable[0].departure_time.strftime("%H:%M UTC")
    return RecoveryOptionsResponse(
        recovery_status=RecoveryStatus.ACTIVATED,
        recovery_activated=True,
        activation_reason=activation_reason,
        current_station=origin,
        destination=dest,
        current_simulated_time=request.current_simulated_time,
        original_connecting_train_number=request.original_connecting_train_number,
        alternatives_count=len(suitable),
        alternatives=suitable,
        unavailable_services=unavailable,
        booking_disclaimer=SEPARATE_BOOKING_DISCLAIMER,
        message=(
            f"Found {len(suitable)} simulated alternative service(s) from {origin} to {dest}; "
            f"earliest departs at {next_dep}."
        ),
        simulated=True,
    )
