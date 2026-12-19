"""End-to-end tests for the 50 Delhi-Kanpur-Lucknow scenarios and FastAPI endpoints."""

from datetime import timedelta

from fastapi.testclient import TestClient

from app.api import app
from app.evaluation_engine import evaluate_scenarios
from app.simulation_engine import load_fog_observations, load_scenarios


def test_fifty_scenarios_schema_categories_and_ground_truth_consistency() -> None:
    """Verify all 50 simulated scenarios load, resolve fog IDs, and match ground truth."""
    scenarios = load_scenarios()
    fog_catalog = load_fog_observations()

    assert len(scenarios) == 50
    categories = {s.category for s in scenarios}
    expected_categories = {
        "recovering_delay",
        "worsening_delay",
        "late_onset_delay",
        "stable_journey",
        "stale_updates",
        "missing_updates",
        "fresh_moderate_fog",
        "fresh_dense_fog",
        "stale_fog",
        "unrelated_route_fog",
        "variable_transfer_and_fluctuation",
    }
    assert expected_categories.issubset(categories)

    missed_count = 0
    safe_count = 0
    for s in scenarios:
        assert s.simulated is True
        assert s.journey.simulated is True
        for fog_id in s.fog_observation_ids:
            assert fog_id in fog_catalog

        arrival_plus_transfer = s.ground_truth.actual_arrival + timedelta(
            minutes=s.ground_truth.actual_transfer_minutes
        )
        expected_missed = arrival_plus_transfer > s.journey.connecting_departure
        assert s.ground_truth.connection_missed == expected_missed
        if expected_missed:
            missed_count += 1
        else:
            safe_count += 1

    assert missed_count > 0
    assert safe_count > 0


def test_all_approaches_evaluated_on_identical_ground_truth() -> None:
    """Full 50-scenario evaluation evaluates Fog Mode, Baseline A, and Baseline B identically."""
    result = evaluate_scenarios()
    assert result.total_scenarios == 50
    assert result.simulated is True
    assert result.fog_mode_metrics.total_scenarios == 50
    assert result.baseline_a_metrics.total_scenarios == 50
    assert result.baseline_b_metrics.total_scenarios == 50

    for item in result.per_scenario_results:
        expected_safe = not item.connection_missed
        if expected_safe:
            assert item.fog_mode.missed_alert is False
            assert item.baseline_a.missed_alert is False
            assert item.baseline_b.missed_alert is False
        else:
            assert item.fog_mode.false_alert is False
            assert item.baseline_a.false_alert is False
            assert item.baseline_b.false_alert is False


def test_fastapi_health_endpoint_preserved() -> None:
    """Stage 1 GET /health still returns HTTP 200 with expected payload."""
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["simulated_data"] is True


def test_fastapi_simulation_endpoints() -> None:
    """GET /simulation/scenarios and POST /simulation/run return valid typed responses."""
    client = TestClient(app)

    list_resp = client.get("/simulation/scenarios")
    assert list_resp.status_code == 200
    scenarios = list_resp.json()
    assert len(scenarios) == 50
    assert all(item["simulated"] is True for item in scenarios)

    run_resp = client.post(
        "/simulation/run",
        json={"scenario_id": "SCN-001", "update_interval_minutes": 10},
    )
    assert run_resp.status_code == 200
    body = run_resp.json()
    assert body["scenario_id"] == "SCN-001"
    assert body["simulated"] is True
    assert len(body["eta_updates"]) > 0
    assert len(body["evaluations"]) > 0
    assert "decision_deadline" in body
    assert "alert_state_history" in body

    missing_resp = client.post(
        "/simulation/run",
        json={"scenario_id": "SCN-DOES-NOT-EXIST"},
    )
    assert missing_resp.status_code == 404


def test_fastapi_evaluation_endpoint() -> None:
    """POST /evaluation/run returns 50-scenario comparison metrics."""
    client = TestClient(app)
    resp = client.post("/evaluation/run")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_scenarios"] == 50
    assert data["simulated"] is True
    assert len(data["per_scenario_results"]) == 50
    assert "fog_mode_metrics" in data
    assert "baseline_a_metrics" in data
    assert "baseline_b_metrics" in data
    assert "summary_comparison" in data
