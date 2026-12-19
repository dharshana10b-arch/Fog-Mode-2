"""Comprehensive tests for the Stage 4 alternative train recovery engine."""

from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import app
from app.models import (
    AlertState,
    RecoveryOptionsRequest,
    RecoveryStatus,
    ReservationStatus,
    ScheduledTrainService,
)
from app.recovery_engine import (
    SEPARATE_BOOKING_DISCLAIMER,
    find_recovery_options,
)


def utc(hour: int, minute: int) -> datetime:
    return datetime(2026, 12, 18, hour, minute, tzinfo=timezone.utc)


def test_case_1_three_suitable_alternatives_returned_in_order() -> None:
    """Cases 1, 7, 8, 9, 10, 12: Next 3 bookable services ordered by departure; UNAVAILABLE skipped."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(12, 10),
        original_connecting_train_number="SIM-12180",
    )
    res = find_recovery_options(req)

    assert res.recovery_status == RecoveryStatus.ACTIVATED
    assert res.recovery_activated is True
    assert res.alternatives_count == 3
    assert len(res.alternatives) == 3
    assert res.booking_disclaimer == SEPARATE_BOOKING_DISCLAIMER

    # Ordered chronologically
    departures = [alt.departure_time for alt in res.alternatives]
    assert departures == sorted(departures)

    # SIM-12004-L (13:05) is UNAVAILABLE so it is NOT recommended as bookable
    numbers = [alt.train_number for alt in res.alternatives]
    assert numbers == ["SIM-11109", "SIM-12536", "SIM-14115"]
    assert all(alt.reservation_status != ReservationStatus.UNAVAILABLE for alt in res.alternatives)
    assert any(u.train_number == "SIM-12004-L" and u.bookable is False for u in res.unavailable_services)

    # Case 8: CONFIRMED
    first = res.alternatives[0]
    assert first.reservation_status == ReservationStatus.CONFIRMED
    assert first.bookable is True
    assert first.availability_confirmed is True
    assert first.journey_duration_minutes == 90

    # Case 9: RAC & WAITLISTED
    second, third = res.alternatives[1], res.alternatives[2]
    assert second.reservation_status == ReservationStatus.RAC
    assert second.bookable is True
    assert second.availability_confirmed is False
    assert third.reservation_status == ReservationStatus.WAITLISTED
    assert third.bookable is True
    assert third.availability_confirmed is False
    assert "not guaranteed" in third.suitability_explanation.lower()


def test_case_2_only_two_alternatives_exist() -> None:
    """Case 2 & Case 11: When only two later services exist, return 2 and flag UNKNOWN properly."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(13, 50),
        original_connecting_train_number="SIM-12180",
    )
    res = find_recovery_options(req)

    assert res.recovery_status == RecoveryStatus.ACTIVATED
    assert res.alternatives_count == 2
    assert [a.train_number for a in res.alternatives] == ["SIM-14115", "SIM-15008"]

    # Case 11: UNKNOWN availability must NOT assume seats are available
    unknown_alt = res.alternatives[1]
    assert unknown_alt.reservation_status == ReservationStatus.UNKNOWN
    assert unknown_alt.bookable is False
    assert unknown_alt.availability_confirmed is False
    assert "unknown" in unknown_alt.suitability_explanation.lower()
    assert "do not assume" in unknown_alt.suitability_explanation.lower()


def test_case_3_no_alternatives_exist() -> None:
    """Case 3 & Case 12: Late evening returns NO_ALTERNATIVES with clear message and disclaimer."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(16, 30),
        original_connecting_train_number="SIM-12180",
    )
    res = find_recovery_options(req)

    assert res.recovery_status == RecoveryStatus.NO_ALTERNATIVES
    assert res.recovery_activated is True
    assert res.alternatives_count == 0
    assert res.alternatives == []
    assert "no remaining alternative" in res.message.lower()
    assert res.booking_disclaimer == SEPARATE_BOOKING_DISCLAIMER


def test_case_4_already_departed_trains_excluded() -> None:
    """Case 4: Trains departing at or before current_simulated_time are excluded."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(12, 35),  # exact departure of SIM-11109
        original_connecting_train_number="SIM-12180",
    )
    res = find_recovery_options(req)
    numbers = [a.train_number for a in res.alternatives]
    assert "SIM-11109" not in numbers
    assert all(a.departure_time > utc(12, 35) for a in res.alternatives)


def test_case_5_original_connecting_train_excluded_even_before_departure() -> None:
    """Case 5: Original connecting train is excluded when recovery triggers early via CRITICAL alert."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(11, 50),
        original_connecting_train_number="SIM-12180",  # departs 12:00
        alert_state=AlertState.CRITICAL,
    )
    res = find_recovery_options(req)
    assert res.recovery_status == RecoveryStatus.ACTIVATED
    assert all(a.train_number != "SIM-12180" for a in res.alternatives)


def test_case_6_unrelated_routes_excluded() -> None:
    """Case 6: Services on other corridors (e.g. CNB->PRYJ, LKO->GKP, AGC->JHS) are excluded."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(12, 10),
        original_connecting_train_number="SIM-12180",
    )
    res = find_recovery_options(req)
    for alt in res.alternatives:
        assert alt.origin_station == "CNB"
        assert alt.destination_station == "LKO"


def test_case_10_only_unavailable_trains_yields_no_bookable_alternatives() -> None:
    """Case 10: If only UNAVAILABLE services exist, none are presented as bookable."""
    only_unavailable = [
        ScheduledTrainService(
            train_id="SIM-99901",
            name="Simulated Sold-Out Express",
            route_id="CNB-LKO-ALT",
            origin="CNB",
            destination="LKO",
            role="alternative",
            scheduled_departure=utc(13, 0),
            scheduled_arrival=utc(14, 30),
        )
    ]
    from app.models import ReservationRecord

    res_map = {
        "SIM-99901": ReservationRecord(
            train_id="SIM-99901",
            status=ReservationStatus.UNAVAILABLE,
            available_seats=0,
        )
    }
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(12, 10),
        original_connecting_train_number="SIM-12180",
        original_connecting_departure=utc(12, 0),
    )
    res = find_recovery_options(req, trains=only_unavailable, reservations=res_map)

    assert res.recovery_status == RecoveryStatus.NO_ALTERNATIVES
    assert res.alternatives == []
    assert res.alternatives_count == 0
    assert len(res.unavailable_services) == 1
    assert res.unavailable_services[0].bookable is False
    assert "unavailable" in res.message.lower()


def test_case_13_recovery_does_not_activate_when_connection_achievable() -> None:
    """Case 13 & Case 12: Minor delay / achievable link returns NOT_NEEDED with disclaimer."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(11, 20),
        original_connecting_train_number="SIM-12180",
        estimated_arrival=utc(11, 30),
        min_transfer_minutes=10.0,  # 11:40 <= 12:00
        alert_state=AlertState.WATCH,
        miss_probability=0.20,
    )
    res = find_recovery_options(req)

    assert res.recovery_status == RecoveryStatus.NOT_NEEDED
    assert res.recovery_activated is False
    assert res.alternatives == []
    assert res.alternatives_count == 0
    assert res.booking_disclaimer == SEPARATE_BOOKING_DISCLAIMER


def test_case_14_recovery_activates_on_physically_missed_eta() -> None:
    """Case 14: ETA + min_transfer exceeding connecting departure activates recovery even before 12:00."""
    req = RecoveryOptionsRequest(
        current_station="CNB",
        destination="LKO",
        current_simulated_time=utc(11, 45),
        original_connecting_train_number="SIM-12180",
        estimated_arrival=utc(11, 54),
        min_transfer_minutes=10.0,  # 12:04 > 12:00
    )
    res = find_recovery_options(req)

    assert res.recovery_status == RecoveryStatus.ACTIVATED
    assert res.recovery_activated is True
    assert res.alternatives_count == 3


def test_case_15_invalid_inputs_rejected_safely() -> None:
    """Case 15: Naive datetimes and identical origin/destination raise ValidationError."""
    with pytest.raises(ValidationError):
        RecoveryOptionsRequest(
            current_station="CNB",
            destination="LKO",
            current_simulated_time=datetime(2026, 12, 18, 12, 10),  # naive
            original_connecting_train_number="SIM-12180",
        )

    with pytest.raises(ValidationError):
        RecoveryOptionsRequest(
            current_station="CNB",
            destination="cnb",  # same station
            current_simulated_time=utc(12, 10),
            original_connecting_train_number="SIM-12180",
        )


def test_fastapi_recovery_options_endpoint() -> None:
    """Verify POST /recovery/options HTTP responses for activated, not-needed, and invalid payloads."""
    client = TestClient(app)

    ok_resp = client.post(
        "/recovery/options",
        json={
            "current_station": "CNB",
            "destination": "LKO",
            "current_simulated_time": "2026-12-18T12:10:00Z",
            "original_connecting_train_number": "SIM-12180",
        },
    )
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["recovery_status"] == "ACTIVATED"
    assert body["alternatives_count"] == 3
    assert body["booking_disclaimer"] == SEPARATE_BOOKING_DISCLAIMER
    assert body["simulated"] is True

    not_needed_resp = client.post(
        "/recovery/options",
        json={
            "current_station": "CNB",
            "destination": "LKO",
            "current_simulated_time": "2026-12-18T11:25:00Z",
            "original_connecting_train_number": "SIM-12180",
        },
    )
    assert not_needed_resp.status_code == 200
    assert not_needed_resp.json()["recovery_status"] == "NOT_NEEDED"

    bad_resp = client.post(
        "/recovery/options",
        json={
            "current_station": "CNB",
            "destination": "CNB",
            "current_simulated_time": "2026-12-18T12:10:00Z",
            "original_connecting_train_number": "SIM-12180",
        },
    )
    assert bad_resp.status_code == 422
