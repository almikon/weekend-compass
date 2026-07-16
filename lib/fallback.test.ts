import { describe, expect, it } from "vitest";
import { fallbackAttractions, fallbackCandidates } from "./fallback";

describe("fallback candidates", () => {
  it("keeps candidates inside the requested radius and sorts by distance", () => {
    const radiusKm = 220;
    const candidates = fallbackCandidates(
      { latitude: 55.7558, longitude: 37.6173 },
      radiusKm,
    );

    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.every((candidate) => candidate.distanceKm >= 20 && candidate.distanceKm <= radiusKm)).toBe(true);
    expect(candidates.map((candidate) => candidate.distanceKm)).toEqual(
      [...candidates].map((candidate) => candidate.distanceKm).sort((a, b) => a - b),
    );
  });

  it("provides fallback candidates outside the original Moscow and London regions", () => {
    const candidates = fallbackCandidates({ latitude: 48.8566, longitude: 2.3522 }, 180);

    expect(candidates.map((item) => item.name)).toEqual(
      expect.arrayContaining(["Rouen", "Reims", "Orléans"]),
    );
  });
});

describe("fallback attractions", () => {
  it("returns meaningful local placeholders", () => {
    const attractions = fallbackAttractions("Коломна");

    expect(attractions).toHaveLength(3);
    expect(attractions[0].name).toContain("Коломна");
  });
});
