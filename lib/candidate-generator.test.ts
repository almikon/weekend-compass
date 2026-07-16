import { describe, expect, it } from "vitest";
import {
  generateCandidates,
  type CandidateGeneratorConfig,
  type RawCandidate,
} from "./candidate-generator";

const origin = { latitude: 0, longitude: 0 };
const baseConfig: CandidateGeneratorConfig = {
  radiusKm: 200,
  minDistanceKm: 20,
  minPopulation: 5_000,
  maxCandidates: 10,
  geographicSectors: 8,
};

function candidate(overrides: Partial<RawCandidate> = {}): RawCandidate {
  return {
    id: "candidate",
    name: "Candidate",
    latitude: 1,
    longitude: 0,
    country: "Testland",
    source: "live",
    placeType: "city",
    population: 100_000,
    ...overrides,
  };
}

describe("Candidate Generator filtering", () => {
  it("removes duplicates and keeps the more significant representation", () => {
    const result = generateCandidates(
      [
        candidate({ id: "small", name: "Тест-город", population: 20_000 }),
        candidate({ id: "large", name: "Тест город", population: 100_000, latitude: 1.01 }),
      ],
      origin,
      baseConfig,
    );

    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].id).toBe("large");
    expect(result.diagnostics.duplicates).toBe(1);
  });

  it("filters candidates that are too close, outside the radius, insignificant, or administrative", () => {
    const result = generateCandidates(
      [
        candidate({ id: "valid" }),
        candidate({ id: "close", latitude: 0.01 }),
        candidate({ id: "far", latitude: 5 }),
        candidate({ id: "small-town", placeType: "town", population: 2_000 }),
        candidate({ id: "admin", placeType: "administrative" }),
      ],
      origin,
      baseConfig,
    );

    expect(result.candidates.map((item) => item.id)).toEqual(["valid"]);
    expect(result.diagnostics).toMatchObject({
      found: 5,
      tooClose: 1,
      outsideRadius: 1,
      insignificant: 1,
      invalid: 1,
      selected: 1,
    });
    expect(result.candidates.every((item) => item.distanceKm <= baseConfig.radiusKm)).toBe(true);
  });
});

describe("Candidate Generator selection", () => {
  it("respects the configured limit and distributes candidates across directions", () => {
    const raw = [
      candidate({ id: "north-1", name: "North 1", latitude: 1, longitude: 0, population: 500_000 }),
      candidate({ id: "north-2", name: "North 2", latitude: 1.2, longitude: 0.05, population: 400_000 }),
      candidate({ id: "east", name: "East", latitude: 0, longitude: 1 }),
      candidate({ id: "south", name: "South", latitude: -1, longitude: 0 }),
      candidate({ id: "west", name: "West", latitude: 0, longitude: -1 }),
    ];
    const result = generateCandidates(raw, origin, { ...baseConfig, maxCandidates: 4, geographicSectors: 4 });

    expect(result.candidates).toHaveLength(4);
    expect(result.candidates.map((item) => item.id)).toEqual(
      expect.arrayContaining(["north-1", "east", "south", "west"]),
    );
    expect(result.candidates.map((item) => item.id)).not.toContain("north-2");
  });

  it("keeps fallback source explicit", () => {
    const result = generateCandidates(
      [candidate({ id: "fallback", source: "fallback", placeType: "town", population: undefined })],
      origin,
      baseConfig,
    );

    expect(result.candidates[0].source).toBe("fallback");
    expect(result.diagnostics.source).toBe("fallback");
  });
});
