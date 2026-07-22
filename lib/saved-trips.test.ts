import { describe, expect, it, vi } from "vitest";
import { historicalDataLabel } from "./saved-trips";
import { refreshedRepeatRequest } from "./storage/repositories";

describe("saved trip presentation and repeat compatibility", () => {
  it("always labels a saved forecast as historical", () => {
    expect(historicalDataLabel("2026-07-19T10:00:00Z", new Date("2026-07-21T12:00:00Z"))).toContain("Исторические данные");
    expect(historicalDataLabel("2026-07-21T10:00:00Z", new Date("2026-07-21T12:00:00Z"))).toContain("сохранено сегодня");
  });

  it("reissues identity and replaces obsolete dates with the next weekend", () => {
    vi.stubGlobal("crypto", { randomUUID: vi.fn().mockReturnValueOnce("00000000-0000-4000-8000-000000000001").mockReturnValueOnce("00000000-0000-4000-8000-000000000002") });
    const result = refreshedRepeatRequest({
      searchId: "old", anonymousSessionId: "old-session", origin: { latitude: 55, longitude: 37 }, radiusKm: 100,
      dates: ["2020-01-01", "2020-01-02"], activity: "nature",
      weatherPreferences: { minimumTemperature: 10, maximumRainProbability: 40, maximumWindSpeed: 30 },
    }, new Date("2026-07-21T10:00:00Z"));
    expect(result).toMatchObject({ searchId: "00000000-0000-4000-8000-000000000001", anonymousSessionId: "00000000-0000-4000-8000-000000000002", dates: ["2026-07-25", "2026-07-26"] });
    vi.unstubAllGlobals();
  });

  it("rejects unknown legacy snapshots safely", () => {
    expect(refreshedRepeatRequest({ schemaVersion: 0 })).toBeNull();
    expect(refreshedRepeatRequest({ origin: { latitude: 999, longitude: 37 }, radiusKm: 100, activity: "nature", weatherPreferences: {} })).toBeNull();
  });

  it("starts a repeated trip on the following Saturday when repeated on Saturday", () => {
    const result = refreshedRepeatRequest({
      searchId: "00000000-0000-4000-8000-000000000010", anonymousSessionId: "00000000-0000-4000-8000-000000000011",
      origin: { latitude: 55, longitude: 37 }, radiusKm: 100, dates: ["2020-01-01", "2020-01-02"], activity: "nature",
      weatherPreferences: { minimumTemperature: 10, maximumRainProbability: 40, maximumWindSpeed: 30 },
    }, new Date("2026-07-25T10:00:00Z"));
    expect(result?.dates).toEqual(["2026-08-01", "2026-08-02"]);
  });
});
