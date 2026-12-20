"""Tests for saved journeys API, data path resolution, and Lambda handler."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.api import app
from app.data_paths import resolve_data_dir
from app.journeys_store import _memory_store

client = TestClient(app)


def setup_function() -> None:
    _memory_store.clear()


def test_resolve_data_dir_finds_repo_data() -> None:
    data_dir = resolve_data_dir()
    assert data_dir.is_dir()
    assert (data_dir / "scenarios.json").is_file()
    assert (data_dir / "trains.json").is_file()


def test_resolve_data_dir_env_override(monkeypatch, tmp_path: Path) -> None:
    monkeypatch.setenv("FOGMODE_DATA_DIR", str(tmp_path))
    assert resolve_data_dir() == tmp_path


def test_journeys_crud_and_isolation(monkeypatch) -> None:
    monkeypatch.delenv("FOGMODE_TABLE", raising=False)

    payload = {
        "label": "Delhi to Lucknow",
        "origin": "ndls",
        "interchange": "cnb",
        "destination": "lko",
        "custom": {
            "firstTrainNumber": "12004",
            "firstTrainName": "Shatabdi",
            "connectingTrainNumber": "12180",
            "connectingTrainName": "Intercity",
            "scheduledArrival": "11:15",
            "connectingDeparture": "12:00",
            "minTransferMinutes": 20,
            "expectedDelayMinutes": 10,
        },
    }

    create_res = client.post("/journeys", json=payload, headers={"X-Passenger-Id": "user-a"})
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["passengerId"] == "user-a"
    assert created["origin"] == "NDLS"
    assert created["interchange"] == "CNB"
    assert created["destination"] == "LKO"
    journey_id = created["journeyId"]

    list_a = client.get("/journeys", headers={"X-Passenger-Id": "user-a"})
    assert list_a.status_code == 200
    assert len(list_a.json()) == 1
    assert list_a.json()[0]["journeyId"] == journey_id

    list_b = client.get("/journeys", headers={"X-Passenger-Id": "user-b"})
    assert list_b.status_code == 200
    assert list_b.json() == []

    delete_wrong = client.delete(f"/journeys/{journey_id}", headers={"X-Passenger-Id": "user-b"})
    assert delete_wrong.status_code == 404

    delete_ok = client.delete(f"/journeys/{journey_id}", headers={"X-Passenger-Id": "user-a"})
    assert delete_ok.status_code == 204

    list_after = client.get("/journeys", headers={"X-Passenger-Id": "user-a"})
    assert list_after.status_code == 200
    assert list_after.json() == []


def test_lambda_handler_importable_and_serves_health() -> None:
    from app.lambda_handler import handler

    event = {
        "version": "2.0",
        "routeKey": "$default",
        "rawPath": "/health",
        "rawQueryString": "",
        "headers": {"host": "example.lambda-url.ap-south-1.on.aws"},
        "requestContext": {
            "http": {
                "method": "GET",
                "path": "/health",
                "protocol": "HTTP/1.1",
                "sourceIp": "127.0.0.1",
                "userAgent": "pytest",
            }
        },
        "isBase64Encoded": False,
    }
    response = handler(event, None)
    assert response["statusCode"] == 200
    assert '"status":"ok"' in response["body"].replace(" ", "")
