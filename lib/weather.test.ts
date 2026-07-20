import { describe, expect, it } from "vitest";
import type { DailyWeather, SearchRequest } from "./types";
import { describeWeather, scoreDay, scoreWeather } from "./weather";

const request: SearchRequest = {
  searchId: "00000000-0000-4000-8000-000000000002",
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  origin: { latitude: 55.7558, longitude: 37.6173 },
  radiusKm: 200,
  dates: ["2026-07-18"],
  activity: "nature",
  weatherPreferences: {
    minimumTemperature: 14,
    maximumRainProbability: 35,
    maximumWindSpeed: 35,
  },
};

function weather(overrides: Partial<DailyWeather> = {}): DailyWeather {
  return {
    date: "2026-07-18",
    minTemperature: 16,
    maxTemperature: 24,
    rainProbability: 10,
    precipitation: 0,
    windSpeed: 8,
    cloudCover: 20,
    weatherCode: 1,
    description: "Преимущественно ясно",
    ...overrides,
  };
}

describe("weather descriptions", () => {
  it("maps known and unknown WMO codes", () => {
    expect(describeWeather(0)).toBe("Ясно");
    expect(describeWeather(777)).toBe("Переменная погода");
  });
});

describe("weather scoring", () => {
  it("prefers a dry comfortable day to a stormy day", () => {
    const good = scoreDay(weather(), request);
    const bad = scoreDay(
      weather({
        minTemperature: 4,
        maxTemperature: 8,
        rainProbability: 95,
        precipitation: 24,
        windSpeed: 60,
        weatherCode: 95,
      }),
      request,
    );

    expect(good).toBeGreaterThan(bad);
    expect(good).toBeGreaterThanOrEqual(90);
    expect(bad).toBeGreaterThanOrEqual(0);
  });

  it("averages daily scores and handles an empty forecast", () => {
    const first = weather();
    const second = weather({ date: "2026-07-19", rainProbability: 45 });
    const expected = Math.round((scoreDay(first, request) + scoreDay(second, request)) / 2);

    expect(scoreWeather([first, second], request)).toBe(expected);
    expect(scoreWeather([], request)).toBe(0);
  });
});
