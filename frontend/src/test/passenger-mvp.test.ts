import { afterEach, describe, expect, it } from "vitest";

import { sortRecoveryOptions } from "@/components/dashboard/RecoveryOptions";
import { toSimulationRequest } from "@/services/adapters";
import {
  buildCustomJourneySnapshot,
  estimateConnectionFromTimes,
  validateStepStations,
  validateStepTimes,
  validateStepTrains,
} from "@/services/connectionEstimate";
import {
  clearJourneyHistory,
  getJourneyHistory,
  removeJourneyFromHistory,
  saveJourneyToHistory,
  updateJourneyHistorySummary,
} from "@/services/journeyHistory";
import type { RecoveryOption, SimulationSettings } from "@/types/fogmode";

afterEach(() => {
  clearJourneyHistory();
});

const baseSettings: SimulationSettings = {
  scenarioId: "SCN-039",
  incomingTrainId: "SIM-22418",
  connectingTrainId: "SIM-12180",
  fogOverride: "DENSE",
  updateIntervalMinutes: null,
  seed: null,
  minTransferMinutes: 10,
  maxTransferMinutes: 20,
  safetyBufferMinutes: 5,
  passengerActionMinutes: 30,
};

describe("connection estimate from entered times", () => {
  it("computes SAFE, WATCH, WARNING, CRITICAL, and UNCERTAIN accurately", () => {
    expect(
      estimateConnectionFromTimes({
        origin: "NDLS",
        interchange: "CNB",
        destination: "LKO",
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:00",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 0,
      }),
    ).toMatchObject({ risk: "SAFE", availableTransferMinutes: 60, delayMinutes: 0 });

    expect(
      estimateConnectionFromTimes({
        origin: "NDLS",
        interchange: "CNB",
        destination: "LKO",
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:00",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 28,
      }),
    ).toMatchObject({
      risk: "WATCH",
      availableTransferMinutes: 32,
      expectedArrival: "11:28",
      explanation: "28 min late, but you still have 32 min to change.",
    });

    expect(
      estimateConnectionFromTimes({
        origin: "NDLS",
        interchange: "CNB",
        destination: "LKO",
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:00",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 35,
      }),
    ).toMatchObject({ risk: "WARNING", availableTransferMinutes: 25 });

    expect(
      estimateConnectionFromTimes({
        origin: "NDLS",
        interchange: "CNB",
        destination: "LKO",
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:00",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 45,
      }),
    ).toMatchObject({ risk: "CRITICAL", availableTransferMinutes: 15 });

    expect(
      estimateConnectionFromTimes({
        origin: "NDLS",
        interchange: "CNB",
        destination: "LKO",
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:00",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: null,
      }),
    ).toMatchObject({ risk: "UNCERTAIN", expectedArrival: null, availableTransferMinutes: null });
  });

  it("handles overnight wrap across midnight", () => {
    const snap = buildCustomJourneySnapshot({
      origin: "NDLS",
      interchange: "CNB",
      destination: "LKO",
      firstTrainNumber: "12004",
      firstTrainName: "Shatabdi",
      connectingTrainNumber: "12180",
      connectingTrainName: "Intercity",
      scheduledArrival: "23:40",
      connectingDeparture: "00:30",
      minTransferMinutes: 20,
      expectedDelayMinutes: 10,
    });
    expect(snap.eta.bufferMinutes).toBe(50);
    expect(snap.journey.estimatedArrival).toBe("23:50");
    expect(snap.risk).toBe("SAFE");
    expect(snap.recoveryQuery).toBeUndefined();

    const critical = buildCustomJourneySnapshot({
      origin: "NDLS",
      interchange: "CNB",
      destination: "LKO",
      firstTrainNumber: "12004",
      firstTrainName: "Shatabdi",
      connectingTrainNumber: "12180",
      connectingTrainName: "Intercity",
      scheduledArrival: "11:15",
      connectingDeparture: "12:00",
      minTransferMinutes: 20,
      expectedDelayMinutes: 55,
    });
    expect(critical.risk).toBe("CRITICAL");
    expect(critical.recoveryQuery).toMatchObject({
      connectingTrain: "12180",
      risk: "CRITICAL",
      minTransferMinutes: 20,
    });
  });

  it("validates stations, trains, and times steps", () => {
    expect(
      validateStepStations({ origin: "NDLS", interchange: "LKO", destination: "LKO" }),
    ).toMatch(/different/i);
    expect(
      validateStepStations({ origin: "NDLS", interchange: "CNB", destination: "LKO" }),
    ).toBeNull();
    expect(
      validateStepTrains({
        firstTrainNumber: "12004",
        firstTrainName: "A",
        connectingTrainNumber: "12004",
        connectingTrainName: "B",
      }),
    ).toMatch(/different/i);
    expect(
      validateStepTimes({
        scheduledArrival: "11:15",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 5,
      }),
    ).toBeNull();
    expect(
      validateStepTimes({
        scheduledArrival: "25:99",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
      }),
    ).toMatch(/valid/i);
  });
});

describe("recovery option sorting", () => {
  it("sorts CONFIRMED > RAC > WAITLISTED > UNKNOWN > UNAVAILABLE", () => {
    const items: RecoveryOption[] = [
      { train: "U", departs: "14:00", arrives: "15:00", status: "UNAVAILABLE", note: "" },
      { train: "K", departs: "13:30", arrives: "14:30", status: "UNKNOWN", note: "" },
      { train: "W", departs: "13:00", arrives: "14:00", status: "WAITLISTED", note: "" },
      { train: "R", departs: "12:30", arrives: "13:30", status: "RAC", note: "" },
      { train: "C", departs: "12:00", arrives: "13:00", status: "CONFIRMED", note: "" },
    ];
    expect(sortRecoveryOptions(items).map((x) => x.status)).toEqual([
      "CONFIRMED",
      "RAC",
      "WAITLISTED",
      "UNKNOWN",
      "UNAVAILABLE",
    ]);
  });
});

describe("adapter & local journey history", () => {
  it("forwards incoming and connecting train IDs when provided", () => {
    expect(toSimulationRequest(baseSettings)).toEqual({
      scenario_id: "SCN-039",
      incoming_train_id: "SIM-22418",
      connecting_train_id: "SIM-12180",
      fog_severity_override: "DENSE",
      min_transfer_minutes: 10,
      max_transfer_minutes: 20,
      safety_buffer_minutes: 5,
      passenger_action_minutes: 30,
    });
  });

  it("saves, updates summary, removes, and clears custom and scenario entries", () => {
    const saved = saveJourneyToHistory({
      label: "Winter Demo Trip",
      origin: "NDLS",
      interchange: "CNB",
      destination: "LKO",
      custom: {
        firstTrainNumber: "12004",
        firstTrainName: "Shatabdi",
        connectingTrainNumber: "12180",
        connectingTrainName: "Intercity",
        scheduledArrival: "11:15",
        connectingDeparture: "12:00",
        minTransferMinutes: 20,
        expectedDelayMinutes: 28,
      },
    });
    expect(getJourneyHistory()).toHaveLength(1);
    updateJourneyHistorySummary(saved.id, {
      risk: "CRITICAL",
      connectionMissed: true,
      actualArrival: "12:00",
      scheduledArrival: "11:15",
      connectingDeparture: "12:00",
      incomingTrain: "12004",
      connectingTrain: "12180",
      headline: "Likely missed",
      simulatedTime: "11:05",
    });
    expect(getJourneyHistory()[0]?.lastSummary?.risk).toBe("CRITICAL");
    removeJourneyFromHistory(saved.id);
    expect(getJourneyHistory()).toEqual([]);
  });
});
