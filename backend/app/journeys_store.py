"""Passenger journey persistence backed by DynamoDB or an in-memory fallback.

Uses Amazon DynamoDB (table name from ``FOGMODE_TABLE``) when deployed on AWS.
When ``FOGMODE_TABLE`` is unset (local development and unit tests), an
in-memory store is used so no AWS credentials are required.
"""

from __future__ import annotations

import os
import threading
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional, Protocol

from pydantic import BaseModel, Field


class SavedJourneyPayload(BaseModel):
    """Request body for saving a passenger journey."""

    journeyId: Optional[str] = Field(default=None, min_length=1, max_length=128)
    label: str = Field(min_length=1, max_length=200)
    origin: str = Field(min_length=1, max_length=32)
    interchange: str = Field(min_length=1, max_length=32)
    destination: str = Field(min_length=1, max_length=32)
    firstTrainDeparture: Optional[str] = None
    settings: Optional[Dict[str, Any]] = None
    custom: Optional[Dict[str, Any]] = None
    lastSummary: Optional[Dict[str, Any]] = None


class StoredJourney(BaseModel):
    """Saved journey item returned by ``/journeys`` endpoints."""

    passengerId: str
    journeyId: str
    label: str
    origin: str
    interchange: str
    destination: str
    createdAt: str
    firstTrainDeparture: Optional[str] = None
    settings: Optional[Dict[str, Any]] = None
    custom: Optional[Dict[str, Any]] = None
    lastSummary: Optional[Dict[str, Any]] = None


class JourneyStore(Protocol):
    def create(self, passenger_id: str, payload: SavedJourneyPayload) -> StoredJourney: ...
    def list_for_passenger(self, passenger_id: str) -> List[StoredJourney]: ...
    def delete(self, passenger_id: str, journey_id: str) -> bool: ...


def _to_dynamo(value: Any) -> Any:
    """Convert floats recursively to Decimal for boto3 DynamoDB compatibility."""
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, dict):
        return {k: _to_dynamo(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_to_dynamo(v) for v in value]
    return value


def _from_dynamo(value: Any) -> Any:
    """Convert Decimal values from DynamoDB back to int/float."""
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, dict):
        return {k: _from_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_dynamo(v) for v in value]
    return value


def _build_record(passenger_id: str, payload: SavedJourneyPayload) -> StoredJourney:
    journey_id = payload.journeyId or f"J-{uuid.uuid4().hex[:12]}"
    created_at = datetime.now(timezone.utc).isoformat()
    return StoredJourney(
        passengerId=passenger_id,
        journeyId=journey_id,
        label=payload.label.strip(),
        origin=payload.origin.strip().upper(),
        interchange=payload.interchange.strip().upper(),
        destination=payload.destination.strip().upper(),
        createdAt=created_at,
        firstTrainDeparture=payload.firstTrainDeparture,
        settings=payload.settings,
        custom=payload.custom,
        lastSummary=payload.lastSummary,
    )


class InMemoryJourneyStore:
    """Thread-safe in-memory journey store for local development and tests."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._items: Dict[str, Dict[str, StoredJourney]] = {}

    def create(self, passenger_id: str, payload: SavedJourneyPayload) -> StoredJourney:
        record = _build_record(passenger_id, payload)
        with self._lock:
            self._items.setdefault(passenger_id, {})[record.journeyId] = record
        return record

    def list_for_passenger(self, passenger_id: str) -> List[StoredJourney]:
        with self._lock:
            items = list(self._items.get(passenger_id, {}).values())
        items.sort(key=lambda item: item.createdAt, reverse=True)
        return items

    def delete(self, passenger_id: str, journey_id: str) -> bool:
        with self._lock:
            bucket = self._items.get(passenger_id)
            if not bucket or journey_id not in bucket:
                return False
            del bucket[journey_id]
            return True

    def clear(self) -> None:
        with self._lock:
            self._items.clear()


class DynamoJourneyStore:
    """Amazon DynamoDB journey store keyed by (passengerId, journeyId)."""

    def __init__(self, table_name: str) -> None:
        import boto3  # Imported lazily so local runs don't fail without AWS config.

        self._table = boto3.resource("dynamodb").Table(table_name)

    def create(self, passenger_id: str, payload: SavedJourneyPayload) -> StoredJourney:
        record = _build_record(passenger_id, payload)
        item = _to_dynamo(record.model_dump(exclude_none=True))
        self._table.put_item(Item=item)
        return record

    def list_for_passenger(self, passenger_id: str) -> List[StoredJourney]:
        from boto3.dynamodb.conditions import Key

        response = self._table.query(
            KeyConditionExpression=Key("passengerId").eq(passenger_id)
        )
        items = [
            StoredJourney.model_validate(_from_dynamo(raw))
            for raw in response.get("Items", [])
        ]
        items.sort(key=lambda item: item.createdAt, reverse=True)
        return items

    def delete(self, passenger_id: str, journey_id: str) -> bool:
        response = self._table.delete_item(
            Key={"passengerId": passenger_id, "journeyId": journey_id},
            ReturnValues="ALL_OLD",
        )
        return "Attributes" in response


_memory_store = InMemoryJourneyStore()


def get_journey_store() -> JourneyStore:
    """Return DynamoDB store when ``FOGMODE_TABLE`` is set, else in-memory."""
    table_name = os.getenv("FOGMODE_TABLE", "").strip()
    if table_name:
        return DynamoJourneyStore(table_name)
    return _memory_store
