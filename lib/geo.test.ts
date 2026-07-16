import { describe, expect, it } from "vitest";
import { estimateDriveMinutes, estimateRoadDistanceKm, formatDuration, haversineKm } from "./geo";

describe("haversineKm", () => {
  it("returns zero for identical coordinates", () => {
    const point = { latitude: 55.7558, longitude: 37.6173 };

    expect(haversineKm(point, point)).toBe(0);
  });

  it("calculates a realistic distance between Moscow and Tula", () => {
    const distance = haversineKm(
      { latitude: 55.7558, longitude: 37.6173 },
      { latitude: 54.193, longitude: 37.6178 },
    );

    expect(distance).toBeGreaterThan(170);
    expect(distance).toBeLessThan(180);
  });
});

describe("travel time helpers", () => {
  it("estimates a positive drive time", () => {
    expect(estimateDriveMinutes(100)).toBe(108);
    expect(estimateRoadDistanceKm(100)).toBe(122);
  });

  it("formats durations with and without hours", () => {
    expect(formatDuration(45)).toBe("45 мин");
    expect(formatDuration(135)).toBe("2 ч 15 мин");
  });
});
