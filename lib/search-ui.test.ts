import { describe, expect, it } from "vitest";
import { getSearchPhase, selectDestinations, validateSearchForm, type SearchFormValues } from "./search-ui";
import type { Destination } from "./types";

const valid: SearchFormValues = { origin: { latitude: 10, longitude: 20 }, originName: "Город", radiusKm: 150, maxTravelMinutes: 180, transport: "any", dates: ["2026-07-18", "2026-07-19"], activity: "nature", minimumTemperature: 10, maximumRainProbability: 40, maximumWindSpeed: 35 };

function destination(id: string, score: number, distanceKm: number, estimatedDriveMinutes: number, route: Destination["routingSource"] = "routing-provider", hasForecast = true): Destination {
  return { id, name: id, coordinates: { latitude: 0, longitude: 0 }, distanceKm, estimatedDriveMinutes, routingSource: route, score, weatherScore: 50, attractionsScore: 50, travelScore: 50, preferenceScore: 50, scoreBreakdown: { weather: 50, attractions: 50, travel: 50, preference: 50, weights: { weather: .4, attractions: .2, travel: .25, preference: .15 }, weighted: { weather: 20, attractions: 10, travel: 12.5, preference: 7.5 }, total: score }, summary: "", explanation: { summary: "", reasons: [], drawback: "" }, weather: [{ date: "2026-07-18", minTemperature: null, maxTemperature: hasForecast ? 20 : null, rainProbability: null, precipitation: null, windSpeed: null, cloudCover: null, weatherCode: null, description: "" }], attractions: [], attractionsStatus: "live", source: "live" };
}

describe("search form validation", () => {
  it("accepts a selected origin and ordered dates within the forecast horizon", () => {
    expect(validateSearchForm(valid, new Date("2026-07-17T12:00:00"))).toEqual({});
  });

  it("returns field-level errors for unselected city, dates and ranges", () => {
    const errors = validateSearchForm({ ...valid, origin: null, radiusKm: 501, dates: ["2026-07-16", "2026-08-10"], minimumTemperature: 41, maximumRainProbability: 101 }, new Date("2026-07-17T12:00:00"));
    expect(errors).toMatchObject({ origin: expect.any(String), radiusKm: expect.any(String), startDate: expect.any(String), endDate: expect.any(String), minimumTemperature: expect.any(String), maximumRainProbability: expect.any(String) });
  });

  it("rejects duplicate and reversed dates", () => {
    expect(validateSearchForm({ ...valid, dates: ["2026-07-19", "2026-07-18"] }, new Date("2026-07-17T12:00:00")).endDate).toContain("не раньше");
    expect(validateSearchForm({ ...valid, dates: ["2026-07-18", "2026-07-18"] }, new Date("2026-07-17T12:00:00")).endDate).toContain("не должны совпадать");
  });
});

describe("result view logic", () => {
  const responseBase = { searchId: "00000000-0000-4000-8000-000000000002", warnings: [], generatedAt: "" };
  const items = [destination("A", 80, 200, 100), destination("B", 90, 100, 180, "estimate"), destination("C", 70, 150, 60, "routing-provider", false)];
  it("sorts deterministically without mutating the API response", () => {
    expect(selectDestinations(items, { sort: "score", requireForecast: false, requireLiveRoute: false }).map((item) => item.id)).toEqual(["B", "A", "C"]);
    expect(selectDestinations(items, { sort: "duration", requireForecast: false, requireLiveRoute: false }).map((item) => item.id)).toEqual(["C", "A", "B"]);
    expect(selectDestinations(items, { sort: "distance", requireForecast: false, requireLiveRoute: false }).map((item) => item.id)).toEqual(["B", "C", "A"]);
    expect(items.map((item) => item.id)).toEqual(["A", "B", "C"]);
  });
  it("combines filters from existing response fields", () => {
    expect(selectDestinations(items, { sort: "score", requireForecast: true, requireLiveRoute: true }).map((item) => item.id)).toEqual(["A"]);
  });
  it("classifies full, partial, fallback and empty responses", () => {
    expect(getSearchPhase({ ...responseBase, destinations: [] })).toBe("empty");
    expect(getSearchPhase({ ...responseBase, destinations: [items[0]] })).toBe("success");
    expect(getSearchPhase({ ...responseBase, destinations: [items[1]] })).toBe("partial");
    expect(getSearchPhase({ ...responseBase, destinations: [{ ...items[0], source: "fallback" }] })).toBe("fallback");
  });
});
