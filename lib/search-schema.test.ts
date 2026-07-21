import { describe, expect, it } from "vitest";
import { InputValidationError } from "./errors";
import { parseSearchRequest } from "./search-schema";

const now = new Date("2026-07-16T12:00:00Z");

function request(dates: string[]) {
  return {
    searchId: "00000000-0000-4000-8000-000000000002",
    anonymousSessionId: "00000000-0000-4000-8000-000000000001",
    origin: { latitude: 55.7558, longitude: 37.6173 },
    originName: "Москва",
    radiusKm: 200,
    dates,
    activity: "nature",
    weatherPreferences: {
      minimumTemperature: 14,
      maximumRainProbability: 35,
      maximumWindSpeed: 35,
    },
  };
}

describe("parseSearchRequest", () => {
  it("accepts an ordered trip inside the forecast horizon", () => {
    expect(parseSearchRequest(request(["2026-07-18", "2026-07-19"]), now).dates).toEqual([
      "2026-07-18",
      "2026-07-19",
    ]);
  });

  it.each([
    ["past date", ["2026-07-15"]],
    ["unavailable forecast", ["2026-08-01"]],
    ["reverse order", ["2026-07-19", "2026-07-18"]],
    ["duplicate dates", ["2026-07-18", "2026-07-18"]],
  ])("rejects %s", (_case, dates) => {
    expect(() => parseSearchRequest(request(dates), now)).toThrow(InputValidationError);
  });

  it("accepts coordinate and radius boundaries", () => {
    expect(parseSearchRequest({ ...request(["2026-07-16"]), origin: { latitude: -90, longitude: 180 }, radiusKm: 30 }, now).radiusKm).toBe(30);
    expect(parseSearchRequest({ ...request(["2026-07-31"]), origin: { latitude: 90, longitude: -180 }, radiusKm: 500 }, now).radiusKm).toBe(500);
  });

  it.each([
    { origin: { latitude: 91, longitude: 0 } },
    { origin: { latitude: 0, longitude: -181 } },
    { radiusKm: 501 },
    { originName: "x".repeat(201) },
    { providerUrl: "http://127.0.0.1/admin" },
  ])("rejects out-of-range or non-allowlisted input %#", (override) => {
    expect(() => parseSearchRequest({ ...request(["2026-07-18"]), ...override }, now)).toThrow(InputValidationError);
  });
});
