"""Tests for CC0 rail network engine and endpoints using a tiny fixture index."""

from __future__ import annotations

import gzip
import json
from pathlib import Path

from fastapi.testclient import TestClient

from app import rail_network
from app.api import app

client = TestClient(app)


def _build_fixture_index():
    """Tiny network: A -> H (overnight) -> B, plus direct A -> B."""
    data = {
        "stations": {
            "AAA": ["Alpha Central", 13.0, 80.0],
            "HHH": ["Hub Junction", 16.5, 80.6],
            "BBB": ["Beta Terminus", 28.6, 77.2],
            "ZZZ": ["Zulu Halt", 20.0, 75.0],
        },
        "trains": {
            "10001": [
                "Direct Night Express",
                "SF",
                [
                    ["AAA", None, 22 * 60, 0],
                    ["HHH", 2 * 60, 2 * 60 + 10, 1],
                    ["BBB", 6 * 60, None, 2],
                ],
            ],
            "20001": [
                "Alpha Hub Link",
                "Exp",
                [
                    ["AAA", None, 18 * 60, 0],
                    ["HHH", 22 * 60, None, 0],
                ],
            ],
            "20002": [
                "Hub Beta Fast",
                "SF",
                [
                    ["HHH", None, 22 * 60 + 30, 0],
                    ["BBB", 4 * 60, None, 1],
                ],
            ],
            "20003": [
                "Too Tight Connection",
                "Exp",
                [
                    ["HHH", None, 22 * 60 + 10, 0],  # only 10m after 20001 arrives
                    ["BBB", 2 * 60, None, 1],
                ],
            ],
        },
        "by_station": {
            "AAA": [["10001", 0], ["20001", 0]],
            "HHH": [["10001", 1], ["20001", 1], ["20002", 0], ["20003", 0]],
            "BBB": [["10001", 2], ["20002", 1], ["20003", 1]],
            "ZZZ": [],
        },
    }
    return rail_network._RailIndex(data)


def setup_function() -> None:
    rail_network.set_cached_index(_build_fixture_index())


def teardown_function() -> None:
    rail_network.set_cached_index(None)


def test_stations_endpoint_and_cache_header() -> None:
    res = client.get("/stations?q=AA&limit=5")
    assert res.status_code == 200
    assert "max-age=" in res.headers.get("cache-control", "")
    items = res.json()
    assert len(items) == 1
    assert items[0]["code"] == "AAA"
    assert items[0]["name"] == "Alpha Central"

    by_name = client.get("/stations?q=hub&limit=5")
    assert by_name.status_code == 200
    assert by_name.json()[0]["code"] == "HHH"


def test_trains_endpoint_and_404() -> None:
    ok = client.get("/trains/10001")
    assert ok.status_code == 200
    assert "max-age=" in ok.headers.get("cache-control", "")
    data = ok.json()
    assert data["number"] == "10001"
    assert len(data["stops"]) == 3
    assert data["stops"][-1]["day_offset"] == 2
    assert data["stops"][-1]["arrival"] == "06:00"

    missing = client.get("/trains/99999")
    assert missing.status_code == 404


def test_network_recovery_direct_and_one_change_respects_min_transfer_and_midnight() -> None:
    res = client.post(
        "/recovery/network",
        json={
            "from_station": "aaa",
            "to_station": "bbb",
            "earliest_departure": "17:30",
            "planned_arrival": "05:00",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["from_station"] == "AAA"
    assert body["to_station"] == "BBB"
    options = body["options"]
    assert len(options) >= 2

    # Every option must be UNKNOWN reservation status with required note.
    for opt in options:
        assert opt["reservation_status"] == "UNKNOWN"
        assert opt["note"] == "Seat availability not available; check before boarding."

    # 20001 (arr HHH 22:00) -> 20002 (dep HHH 22:30, 30m transfer >= 20m, arr BBB 04:00 day 1)
    # should beat direct 10001 (arr BBB 06:00 day 2).
    first = options[0]
    assert [leg["train_number"] for leg in first["legs"]] == ["20001", "20002"]
    assert first["transfer_minutes"] == 30
    assert first["stops_change"] == "HHH"
    assert first["arrival"] == "04:00"

    # 20003 departs HHH at 22:10 (only 10m after 20001 arrives at 22:00), so it must wait
    # until the next day (1450m transfer), never be offered as a 10m transfer.
    for opt in options:
        if [leg["train_number"] for leg in opt["legs"]] == ["20001", "20003"]:
            assert opt["transfer_minutes"] >= 20

    # Direct train 10001 must also be included.
    direct = [opt for opt in options if [leg["train_number"] for leg in opt["legs"]] == ["10001"]]
    assert len(direct) == 1
    assert direct[0]["arrival"] == "06:00"


def test_load_index_from_gzip_file(tmp_path: Path) -> None:
    fx = _build_fixture_index()
    gz_path = tmp_path / "rail_index.json.gz"
    payload = {"stations": fx.stations, "trains": fx.trains, "by_station": fx.by_station}
    with gzip.open(gz_path, "wb") as fh:
        fh.write(json.dumps(payload).encode("utf-8"))
    loaded = rail_network.load_index(gz_path)
    assert len(loaded.stations) == 4
    assert len(loaded.trains) == 4
