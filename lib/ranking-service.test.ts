import { describe, expect, it } from "vitest";
import { DEFAULT_RANKING_CONFIG, validateRankingWeights } from "./ranking-config";
import {
  calculateAttractionsScore,
  calculateDestinationScore,
  calculatePreferenceScore,
  calculateTravelScore,
  calculateWeatherScore,
} from "./ranking-service";
import type { Attraction, DailyWeather, SearchRequest } from "./types";

const request: SearchRequest = {
  searchId: "00000000-0000-4000-8000-000000000002",
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  origin: { latitude: 55.75, longitude: 37.62 },
  radiusKm: 200,
  dates: ["2026-07-18"],
  activity: "nature",
  weatherPreferences: { minimumTemperature: 14, maximumRainProbability: 35, maximumWindSpeed: 35 },
};

function day(overrides: Partial<DailyWeather> = {}): DailyWeather {
  return {
    date: "2026-07-18", minTemperature: 16, maxTemperature: 24, rainProbability: 10,
    precipitation: 0, windSpeed: 8, cloudCover: 15, weatherCode: 1, description: "Ясно",
    ...overrides,
  };
}

const natureAttractions: Attraction[] = [
  { name: "Парк", category: "nature", source: "fallback" },
  { name: "Озеро", category: "nature", source: "fallback" },
  { name: "Музей", category: "culture", source: "fallback" },
];

describe("ranking weights", () => {
  it("uses default weights that add up to one", () => {
    expect(Object.values(DEFAULT_RANKING_CONFIG.weights).reduce((sum, value) => sum + value, 0)).toBe(1);
  });

  it("rejects invalid totals and out-of-range values", () => {
    expect(() => validateRankingWeights({ weather: 0.5, travel: 0.5, attractions: 0.2, preference: 0 })).toThrow(/add up to 1/);
    expect(() => validateRankingWeights({ weather: 1.1, travel: -0.1, attractions: 0, preference: 0 })).toThrow(/between 0 and 1/);
  });
});

describe("ranking components", () => {
  it("scores comfortable dry weather above hostile weather and stays bounded", () => {
    const good = calculateWeatherScore([day()], request);
    const hostile = calculateWeatherScore([day({
      minTemperature: -5, maxTemperature: 0, rainProbability: 100, precipitation: 30,
      windSpeed: 80, cloudCover: 100, weatherCode: 95,
    })], request);
    expect(good).toBeGreaterThanOrEqual(90);
    expect(hostile).toBeGreaterThanOrEqual(0);
    expect(hostile).toBeLessThan(good);
    expect(calculateWeatherScore([], request)).toBe(0);
  });

  it("formalizes distance and duration penalties", () => {
    expect(calculateTravelScore({ distanceKm: 30, durationMinutes: 45 }, 200)).toBeGreaterThan(
      calculateTravelScore({ distanceKm: 190, durationMinutes: 240 }, 200),
    );
    expect(calculateTravelScore({ distanceKm: 30, durationMinutes: 45 }, 0)).toBe(0);
  });

  it("rewards attraction quantity and activity relevance", () => {
    expect(calculateAttractionsScore(natureAttractions, "nature")).toBeGreaterThan(
      calculateAttractionsScore(natureAttractions, "city"),
    );
    expect(calculateAttractionsScore([], "nature")).toBe(0);
  });

  it("rewards verified high-quality places over weak objects", () => {
    const strong: Attraction[] = [
      { name: "Национальный музей", category: "culture", source: "openstreetmap", quality: 95 },
      { name: "Историческая усадьба", category: "culture", source: "openstreetmap", quality: 85 },
    ];
    const weak = strong.map((item) => ({ ...item, quality: 25 }));
    expect(calculateAttractionsScore(strong, "culture")).toBeGreaterThan(
      calculateAttractionsScore(weak, "culture"),
    );
  });

  it("scores explicit weather and activity preferences", () => {
    const matching = calculatePreferenceScore([day()], natureAttractions, request);
    const mismatching = calculatePreferenceScore(
      [day({ maxTemperature: 5, rainProbability: 90, windSpeed: 60 })],
      [{ name: "Музей", category: "culture", source: "fallback" }],
      request,
    );
    expect(matching).toBeGreaterThan(mismatching);
  });
});

describe("destination score", () => {
  it("returns a deterministic expanded breakdown", () => {
    expect(calculateDestinationScore({ weather: 100, travel: 80, attractions: 60, preference: 40 })).toEqual({
      weather: 100, travel: 80, attractions: 60, preference: 40,
      weights: { weather: 0.45, travel: 0.25, attractions: 0.15, preference: 0.15 },
      weighted: { weather: 45, travel: 20, attractions: 9, preference: 6 }, total: 80,
    });
  });

  it("clamps every incoming component to 0–100", () => {
    const result = calculateDestinationScore({ weather: 150, travel: -20, attractions: 1000, preference: -1 });
    expect(result).toMatchObject({ weather: 100, travel: 0, attractions: 100, preference: 0 });
    expect(result.total).toBeGreaterThanOrEqual(0);
    expect(result.total).toBeLessThanOrEqual(100);
  });
});
