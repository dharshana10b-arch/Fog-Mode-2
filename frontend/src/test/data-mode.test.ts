import { afterEach, describe, expect, it, vi } from "vitest";

import {
  loadJourneyFeed,
  loadRecoveryBoard,
  mapEvaluation,
  toRecoveryRequest,
} from "@/services/adapters";
import { getDataMode, setApiBaseUrl, setDataMode } from "@/services/config";
import { MOCK_SNAPSHOTS } from "@/services/mock/mockJourney";
import { evaluationRunResponse } from "@/services/schemas";
import type { SimulationSettings } from "@/types/fogmode";

/*
 * Backend answers written to the contract in src/services/schemas.ts. Fields the schema
 * defaults (simulated, source, observation_id, section_id, notes, reasons) are left out in
 * places on purpose, as a real backend answer may omit them.
 */
const BASE = "http://backend.test";
const at = (time: string) => `2025-01-10T${time}:00+05:30`;

const SCENARIOS = [
  {
    scenario_id: "S01",
    title: "Fog builds late",
    category: "missed",
    description: "Dense fog sets in near the junction.",
    route_id: "R1",
    incoming_train_id: "12301",
    connecting_train_id: "12951",
    pattern: "LATE_ONSET_DELAY",
    simulated: true,
  },
];

function evaluation(overrides: Record<string, unknown>) {
  return {
    journey_id: "J1",
    evaluation_time: at("09:30"),
    state: "WATCH",
    raw_state: "WATCH",
    should_notify: true,
    deduplicated: false,
    early_warning_suppressed: false,
    decision_deadline: at("10:20"),
    early_warning_start: at("09:20"),
    past_decision_deadline: false,
    miss_probability: 0.35,
    latest_eta: at("10:12"),
    last_update_at: at("09:28"),
    last_update_age_minutes: 2,
    is_stale: false,
    eta_trend: "WORSENING",
    scheduled_margin_minutes: 45,
    required_margin_minutes: 25,
    expected_slack_minutes: 8,
    active_fog_severity: "MODERATE",
    fog_applied: true,
    uncertainty: {
      base_sigma_minutes: 2,
      horizon_sigma_minutes: 1,
      stale_sigma_minutes: 0,
      fog_sigma_minutes: 3,
      eta_sigma_minutes: 4,
      transfer_sigma_minutes: 1,
      total_sigma_minutes: 4.1,
    },
    reasons: ["ETA is slipping.", "Moderate fog on the route."],
    summary: "Connection at risk",
    next_session_state: {},
    ...overrides,
  };
}

const RUN = {
  scenario_id: "S01",
  title: "Fog builds late",
  category: "missed",
  pattern: "LATE_ONSET_DELAY",
  journey: {
    journey_id: "J1",
    route_id: "R1",
    incoming_train_id: "12301",
    connecting_train_id: "12951",
    scheduled_arrival: at("10:00"),
    connecting_departure: at("10:45"),
    min_transfer_minutes: 10,
    max_transfer_minutes: 15,
    safety_buffer_minutes: 5,
    passenger_action_minutes: 5,
  },
  decision_deadline: at("10:20"),
  eta_updates: [{ observed_at: at("09:28"), eta: at("10:12") }],
  fog_observations: [
    // Too old for the backend's fog window by 10:00, when it reports no active fog.
    { route_id: "R1", observed_at: at("08:00"), severity: "NONE", visibility_meters: 5000 },
    { route_id: "R1", observed_at: at("09:20"), severity: "MODERATE", visibility_meters: 400 },
  ],
  evaluations: [
    evaluation({}),
    evaluation({
      evaluation_time: at("10:00"),
      state: "UNCERTAIN",
      raw_state: "UNCERTAIN",
      latest_eta: null,
      uncertainty: null,
      miss_probability: null,
      last_update_age_minutes: null,
      is_stale: true,
      active_fog_severity: "NONE",
      fog_applied: false,
      eta_trend: "UNKNOWN",
      summary: "No recent update",
    }),
  ],
  alert_state_history: [
    {
      timestamp: at("09:30"),
      from_state: null,
      to_state: "WATCH",
      should_notify: true,
      miss_probability: 0.35,
      eta_trend: "WORSENING",
      explanation: "Risk rose above the watch threshold.",
    },
  ],
  ground_truth: {
    actual_arrival: at("10:31"),
    actual_transfer_minutes: 14,
    connection_missed: true,
  },
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers each backend path from the table and records what was asked. */
function stubBackend(answers: Record<string, () => Response>) {
  const calls: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const answer = answers[url.slice(BASE.length)];
      if (!answer) throw new TypeError("fetch failed");
      return answer();
    }),
  );
  return calls;
}

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe("mock and live data", () => {
  it("starts on mock data and can be switched to live", () => {
    expect(getDataMode()).toBe("mock");
    setDataMode("live");
    expect(getDataMode()).toBe("live");
  });

  it("serves the mock journey, labelled as mock, in mock mode", async () => {
    const feed = await loadJourneyFeed("mock");
    expect(feed.source).toBe("mock");
    expect(feed.snapshots.length).toBeGreaterThan(0);
  });

  it("falls back to the built-in demo journey in live mode without a backend address", async () => {
    const feed = await loadJourneyFeed("live");
    expect(feed.source).toBe("mock");
    expect(feed.snapshots).toBe(MOCK_SNAPSHOTS);
  });
});

describe("live simulation", () => {
  it("maps a backend simulation run into dashboard snapshots", async () => {
    setApiBaseUrl(`${BASE}/`);
    const calls = stubBackend({
      "/simulation/scenarios": () => json(SCENARIOS),
      "/simulation/run": () => json(RUN),
    });

    const feed = await loadJourneyFeed("live");

    // With nothing chosen, the first listed scenario runs with the backend's own settings.
    expect(calls.map((call) => call.url)).toEqual([
      `${BASE}/simulation/scenarios`,
      `${BASE}/simulation/run`,
    ]);
    expect(calls[1]?.body).toEqual({ scenario_id: "S01" });

    expect(feed.snapshots).toHaveLength(2);
    const [first, second] = feed.snapshots;
    expect(first).toMatchObject({
      risk: "WATCH",
      time: "09:30",
      headline: "Connection at risk",
      explanation: "ETA is slipping. Moderate fog on the route.",
      journey: {
        origin: null,
        destination: null,
        route: "R1",
        inboundTrain: "12301",
        connectingTrain: "12951",
        scheduledArrival: "10:00",
        estimatedArrival: "10:12",
        connectingDeparture: "10:45",
      },
      eta: {
        points: [{ at: "09:30", delayMinutes: 12, lowMinutes: 8, highMinutes: 16 }],
        bufferMinutes: 45,
        rangeLabel: "±4 min",
        freshnessSeconds: 120,
        stale: false,
      },
      fog: {
        condition: "Moderate fog",
        visibilityMeters: 400,
        observationAgeMinutes: 10,
        uncertaintyLabel: "+3 min",
      },
      deadline: { latestActionTime: "10:20", minutesToDeadline: 50, minutesToDeparture: 75 },
      recovery: [],
      recoveryQuery: {
        at: at("09:30"),
        connectingTrain: "12951",
        connectingDeparture: at("10:45"),
        estimatedArrival: at("10:12"),
        minTransferMinutes: 10,
        risk: "WATCH",
        missProbability: 0.35,
      },
    });
    // What the backend left null stays empty instead of being filled in.
    expect(second).toMatchObject({
      risk: "UNCERTAIN",
      journey: { estimatedArrival: null },
      eta: { rangeLabel: "—", freshnessSeconds: null, stale: true },
      fog: { condition: "No active fog", visibilityMeters: null, observationAgeMinutes: null },
    });
    expect(feed.run).toMatchObject({
      scenarioId: "S01",
      changes: [{ time: "09:30", from: null, to: "WATCH", notified: true }],
      outcome: { actualArrival: "10:31", connectionMissed: true, notes: "" },
    });
  });

  it("labels a backend journey as backend data and shows none of the mock journey", async () => {
    setApiBaseUrl(BASE);
    stubBackend({
      "/simulation/scenarios": () => json(SCENARIOS),
      "/simulation/run": () => json(RUN),
    });

    const feed = await loadJourneyFeed("live");

    expect(feed.source).toBe("backend");
    expect(feed.snapshots).not.toBe(MOCK_SNAPSHOTS);
    for (const snapshot of feed.snapshots) expect(MOCK_SNAPSHOTS).not.toContainEqual(snapshot);
  });

  it("sends only the settings the visitor chose", async () => {
    setApiBaseUrl(BASE);
    const calls = stubBackend({ "/simulation/run": () => json(RUN) });
    const settings: SimulationSettings = {
      scenarioId: "S01",
      fogOverride: "DENSE",
      updateIntervalMinutes: 5,
      seed: null,
      minTransferMinutes: null,
      maxTransferMinutes: null,
      safetyBufferMinutes: null,
      passengerActionMinutes: null,
    };

    await loadJourneyFeed("live", settings);

    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({
      scenario_id: "S01",
      fog_severity_override: "DENSE",
      update_interval_minutes: 5,
    });
  });

  it("reports a backend error without falling back to mock data", async () => {
    setApiBaseUrl(BASE);
    stubBackend({
      "/simulation/scenarios": () => json(SCENARIOS),
      "/simulation/run": () => json({ detail: "Unknown scenario" }, 404),
    });

    await expect(loadJourneyFeed("live")).rejects.toMatchObject({
      kind: "http",
      status: 404,
      message: expect.stringContaining("Unknown scenario"),
    });
  });

  it("falls back to demo journey silently when backend is unreachable", async () => {
    setApiBaseUrl(BASE);
    stubBackend({});

    const feed = await loadJourneyFeed("live");
    expect(feed.source).toBe("mock");
    expect(feed.snapshots).toBe(MOCK_SNAPSHOTS);
  });

  it("rejects a backend answer that does not match the contract", async () => {
    setApiBaseUrl(BASE);
    stubBackend({ "/simulation/scenarios": () => json({}) });
    await expect(loadJourneyFeed("live")).rejects.toMatchObject({ kind: "invalid" });

    stubBackend({
      "/simulation/scenarios": () => json(SCENARIOS),
      "/simulation/run": () => json({ ...RUN, evaluations: [evaluation({ state: "DOOMED" })] }),
    });
    await expect(loadJourneyFeed("live")).rejects.toMatchObject({
      kind: "invalid",
      message: expect.stringContaining("evaluations.0.state"),
    });
  });

  it("rejects a backend answer that is not JSON", async () => {
    setApiBaseUrl(BASE);
    stubBackend({ "/simulation/scenarios": () => new Response("<html>", { status: 200 }) });

    await expect(loadJourneyFeed("live")).rejects.toMatchObject({ kind: "parse" });
  });
});

describe("live recovery and evaluation", () => {
  const query = {
    at: at("09:30"),
    connectingTrain: "12951",
    connectingDeparture: at("10:45"),
    estimatedArrival: null,
    minTransferMinutes: 10,
    risk: "WARNING",
    missProbability: null,
  } as const;

  it("builds the recovery request from the journey moment and leaves unknowns out", () => {
    expect(toRecoveryRequest(query, { current: "NDLS", destination: "BCT" })).toEqual({
      current_station: "NDLS",
      destination: "BCT",
      current_simulated_time: at("09:30"),
      original_connecting_train_number: "12951",
      original_connecting_departure: at("10:45"),
      min_transfer_minutes: 10,
      alert_state: "WARNING",
    });
  });

  it("shows recovery options as the recovery endpoint returned them", async () => {
    setApiBaseUrl(BASE);
    const train = {
      train_name: "Rajdhani",
      train_number: "12953",
      origin_station: "NDLS",
      destination_station: "BCT",
      departure_time: at("11:25"),
      arrival_time: at("23:10"),
      journey_duration_minutes: 705,
      reservation_status: "RAC",
      bookable: true,
      availability_confirmed: false,
      suitability_explanation: "Leaves 40 minutes after the missed connection.",
    };
    const calls = stubBackend({
      "/recovery/options": () =>
        json({
          recovery_status: "ACTIVATED",
          recovery_activated: true,
          activation_reason: "WARNING",
          current_station: "NDLS",
          destination: "BCT",
          current_simulated_time: at("09:30"),
          original_connecting_train_number: "12951",
          alternatives_count: 1,
          alternatives: [train],
          booking_disclaimer: "Simulated availability.",
          message: "One later service found.",
        }),
    });

    const board = await loadRecoveryBoard(query, { current: "NDLS", destination: "BCT" });

    expect(calls[0]?.url).toBe(`${BASE}/recovery/options`);
    expect(board).toEqual({
      source: "backend",
      status: "ACTIVATED",
      message: "One later service found.",
      disclaimer: "Simulated availability.",
      options: [
        {
          train: "Rajdhani · 12953",
          departs: "11:25",
          arrives: "23:10",
          status: "RAC",
          note: "Leaves 40 minutes after the missed connection.",
        },
      ],
      unavailable: [],
    });
  });

  it("shows evaluation figures only where the backend counted something", () => {
    const metrics = (name: string, overrides: Record<string, number> = {}) => ({
      approach_name: name,
      total_scenarios: 2,
      safe_connections: 1,
      missed_connections: 1,
      false_alerts: 0,
      false_alert_rate: 0,
      missed_connection_alerts: 0,
      missed_connection_alert_rate: 0,
      average_alert_lead_time_minutes: 18.25,
      alerted_scenarios_count: 1,
      duplicate_alert_count: 0,
      recovery_applicable_count: 0,
      recovery_recognized_count: 0,
      recovery_recognition_rate: 0,
      ...overrides,
    });
    const outcome = (name: string, overrides: Record<string, unknown> = {}) => ({
      approach_name: name,
      alert_issued: true,
      lead_time_minutes: 18.25,
      false_alert: false,
      missed_alert: false,
      actionable_alerts_fired: 1,
      duplicate_alerts: 0,
      recovery_recognized: false,
      ...overrides,
    });
    const response = evaluationRunResponse.parse({
      total_scenarios: 2,
      fog_mode_metrics: metrics("Fog Mode"),
      baseline_a_metrics: metrics("Baseline A", { false_alerts: 1, false_alert_rate: 1 }),
      baseline_b_metrics: metrics("Baseline B", { alerted_scenarios_count: 0 }),
      per_scenario_results: [
        {
          scenario_id: "S01",
          title: "Fog builds late",
          category: "missed",
          connection_missed: true,
          decision_deadline: at("10:20"),
          actual_arrival: at("10:31"),
          connecting_departure: at("10:45"),
          fog_mode: outcome("Fog Mode"),
          baseline_a: outcome("Baseline A", { false_alert: true }),
          baseline_b: outcome("Baseline B", { alert_issued: false, missed_alert: true }),
        },
      ],
      summary_comparison: {
        metric_definitions: { false_alert_rate: "False alerts over made connections." },
        notes: ["All scenarios are simulated."],
      },
    });

    const report = mapEvaluation(response);

    expect(report.approaches).toEqual(["Fog Mode", "Baseline A", "Baseline B"]);
    const row = (key: string) => report.rows.find((item) => item.key === key);
    expect(row("false_alert_rate")).toMatchObject({
      definition: "False alerts over made connections.",
      cells: [{ value: "0%" }, { value: "100%" }, { value: "0%" }],
    });
    expect(row("average_alert_lead_time_minutes")?.cells.map((cell) => cell.value)).toEqual([
      "18.3 min",
      "18.3 min",
      "—",
    ]);
    // Nothing to recognise in any scenario: a dash, not 0%.
    expect(row("recovery_recognition_rate")?.cells.map((cell) => cell.value)).toEqual([
      "—",
      "—",
      "—",
    ]);
    expect(report.scenarios[0]?.outcomes).toEqual([
      { text: "Alerted 18.3 min ahead", tone: "good" },
      { text: "False alert", tone: "bad" },
      { text: "Missed alert", tone: "bad" },
    ]);
    expect(report.notes).toEqual(["All scenarios are simulated."]);
  });
});
