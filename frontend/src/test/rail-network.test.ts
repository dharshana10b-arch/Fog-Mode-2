import { describe, expect, it } from "vitest";

import {
  extractStationCode,
  formatPlanDelta,
  getTrainAutofillTimes,
  mapNetworkRecoveryResponse,
  mapStations,
  toNetworkRecoveryRequest,
  UNKNOWN_SEAT_NOTE,
} from "@/services/railNetwork";
import { networkRecoveryResponse, stationsResponse, trainLookupResponse } from "@/services/schemas";

describe("rail network schemas and mappers", () => {
  it("validates and maps GET /stations responses", () => {
    const raw = [
      { code: "MAS", name: "CHENNAI CENTRAL", lat: 13.08476, lon: 80.27486 },
      { code: "NDLS", name: "NEW DELHI", lat: 28.64289, lon: 77.21909 },
    ];
    const parsed = stationsResponse.parse(raw);
    expect(mapStations(parsed)).toEqual([
      { code: "MAS", name: "CHENNAI CENTRAL", label: "MAS — CHENNAI CENTRAL" },
      { code: "NDLS", name: "NEW DELHI", label: "NDLS — NEW DELHI" },
    ]);
    expect(extractStationCode("mas — chennai central")).toBe("MAS");
    expect(extractStationCode("  bza ")).toBe("BZA");
  });

  it("validates GET /trains/{number} and extracts interchange/destination times", () => {
    const parsed = trainLookupResponse.parse({
      number: "12615",
      name: "Grand Trunk (GT) Express",
      type: "SF",
      stops: [
        {
          station_code: "MAS",
          station_name: "CHENNAI CENTRAL",
          arrival: null,
          departure: "19:15",
          arrival_minutes: null,
          departure_minutes: 1155,
          day_offset: 0,
        },
        {
          station_code: "BZA",
          station_name: "VIJAYAWADA JN",
          arrival: "01:55",
          departure: "02:05",
          arrival_minutes: 115,
          departure_minutes: 125,
          day_offset: 1,
        },
        {
          station_code: "NDLS",
          station_name: "NEW DELHI",
          arrival: "06:20",
          departure: null,
          arrival_minutes: 380,
          departure_minutes: null,
          day_offset: 2,
        },
      ],
    });

    expect(getTrainAutofillTimes(parsed, { interchange: "bza", destination: "ndls" })).toEqual({
      name: "Grand Trunk (GT) Express",
      interchangeArrival: "01:55",
      interchangeDeparture: "02:05",
      destinationArrival: "06:20",
    });

    expect(getTrainAutofillTimes(parsed, { interchange: "UNKNOWN", destination: "LKO" })).toEqual({
      name: "Grand Trunk (GT) Express",
      interchangeArrival: null,
      interchangeDeparture: null,
      destinationArrival: null,
    });
  });

  it("builds POST /recovery/network requests cleanly", () => {
    expect(
      toNetworkRecoveryRequest({
        fromStation: "bza — vijayawada jn",
        toStation: "ndls",
        earliestDeparture: "04:20",
        plannedArrival: null,
      }),
    ).toEqual({
      from_station: "BZA",
      to_station: "NDLS",
      earliest_departure: "04:20",
      max_results: 8,
    });

    expect(
      toNetworkRecoveryRequest({
        fromStation: "MAS",
        toStation: "NDLS",
        earliestDeparture: "18:00",
        plannedArrival: "06:00",
        maxResults: 5,
      }),
    ).toEqual({
      from_station: "MAS",
      to_station: "NDLS",
      earliest_departure: "18:00",
      planned_arrival: "06:00",
      max_results: 5,
    });
  });

  it("formats arrival deltas against plan", () => {
    expect(formatPlanDelta(null)).toBeNull();
    expect(formatPlanDelta(undefined)).toBeNull();
    expect(formatPlanDelta(0)).toBe("on time with plan");
    expect(formatPlanDelta(-15)).toBe("on time with plan");
    expect(formatPlanDelta(35)).toBe("arrives ~35 min later than planned");
  });

  it("maps direct and 1-change POST /recovery/network responses and excludes original direct train", () => {
    const parsed = networkRecoveryResponse.parse({
      from_station: "MAS",
      to_station: "NDLS",
      earliest_departure: "18:00",
      planned_arrival: "06:20",
      count: 3,
      source: "datameet/railways (CC0)",
      options: [
        {
          legs: [
            {
              train_number: "12621",
              train_name: "Tamil Nadu Express",
              train_type: "SF",
              from_station: "MAS",
              from_station_name: "CHENNAI CENTRAL",
              to_station: "NDLS",
              to_station_name: "NEW DELHI",
              departure: "22:00",
              arrival: "07:00",
              departure_day_offset: 0,
              arrival_day_offset: 2,
              duration_minutes: 1980,
            },
          ],
          stops_change: null,
          stops_change_name: null,
          transfer_minutes: 0,
          total_duration_minutes: 1980,
          elapsed_from_earliest_minutes: 2220,
          arrival: "07:00",
          arrival_day_offset: 2,
          later_than_planned_minutes: 40,
          reservation_status: "UNKNOWN",
          note: UNKNOWN_SEAT_NOTE,
        },
        {
          legs: [
            {
              train_number: "12615",
              train_name: "Grand Trunk (GT) Express",
              train_type: "SF",
              from_station: "MAS",
              from_station_name: "CHENNAI CENTRAL",
              to_station: "NDLS",
              to_station_name: "NEW DELHI",
              departure: "19:15",
              arrival: "06:20",
              departure_day_offset: 0,
              arrival_day_offset: 2,
              duration_minutes: 2105,
            },
          ],
          stops_change: null,
          stops_change_name: null,
          transfer_minutes: 0,
          total_duration_minutes: 2105,
          elapsed_from_earliest_minutes: 2180,
          arrival: "06:20",
          arrival_day_offset: 2,
          later_than_planned_minutes: 0,
          reservation_status: "UNKNOWN",
          note: UNKNOWN_SEAT_NOTE,
        },
        {
          legs: [
            {
              train_number: "12759",
              train_name: "Charminar Express",
              train_type: "SF",
              from_station: "MAS",
              from_station_name: "CHENNAI CENTRAL",
              to_station: "BZA",
              to_station_name: "VIJAYAWADA JN",
              departure: "18:10",
              arrival: "01:10",
              departure_day_offset: 0,
              arrival_day_offset: 1,
              duration_minutes: 420,
            },
            {
              train_number: "12615",
              train_name: "Grand Trunk (GT) Express",
              train_type: "SF",
              from_station: "BZA",
              from_station_name: "VIJAYAWADA JN",
              to_station: "NDLS",
              to_station_name: "NEW DELHI",
              departure: "02:05",
              arrival: "06:20",
              departure_day_offset: 1,
              arrival_day_offset: 2,
              duration_minutes: 1695,
            },
          ],
          stops_change: "BZA",
          stops_change_name: "VIJAYAWADA JN",
          transfer_minutes: 55,
          total_duration_minutes: 2170,
          elapsed_from_earliest_minutes: 2180,
          arrival: "06:20",
          arrival_day_offset: 2,
          later_than_planned_minutes: 0,
          reservation_status: "UNKNOWN",
          note: UNKNOWN_SEAT_NOTE,
        },
      ],
    });

    const mapped = mapNetworkRecoveryResponse(parsed, { excludeTrainNumber: "12621" });
    expect(mapped).toHaveLength(2);
    expect(mapped[0]).toMatchObject({
      isDirect: true,
      primaryTrainNumber: "12615",
      departs: "19:15",
      arrives: "06:20",
      arrivalDayOffset: 2,
      deltaLabel: "on time with plan",
      reservationStatus: "UNKNOWN",
      note: UNKNOWN_SEAT_NOTE,
    });
    expect(mapped[1]).toMatchObject({
      isDirect: false,
      changeStation: "BZA",
      changeStationName: "VIJAYAWADA JN",
      transferMinutes: 55,
      reservationStatus: "UNKNOWN",
    });
    expect(mapped[1]?.legs).toHaveLength(2);

    const all = mapNetworkRecoveryResponse(parsed);
    expect(all[0]?.deltaLabel).toBe("arrives ~40 min later than planned");
  });
});
