import { describe, expect, it, vi } from "vitest";
import { ForecastUnavailableError } from "./errors";
import type { WeatherProvider } from "./provider-ports";
import type { NormalizedForecast } from "./types";
import { createWeatherService } from "./weather-service";

const coordinates = { latitude: 55.7558, longitude: 37.6173 };

function forecast(overrides: Partial<NormalizedForecast> = {}): NormalizedForecast {
  return {
    timezone: "Europe/Moscow",
    utcOffsetSeconds: 10800,
    status: "available",
    days: [],
    hours: [],
    unavailableDates: [],
    ...overrides,
  };
}

describe("Weather Service cache", () => {
  it("deduplicates concurrent calls and serves the short-term cache", async () => {
    const upstream: WeatherProvider = { getForecast: vi.fn().mockResolvedValue(forecast()) };
    const service = createWeatherService(upstream, { cacheTtlMs: 1_000 });

    const [first, second] = await Promise.all([
      service.getForecast(coordinates, ["2026-07-18"]),
      service.getForecast(coordinates, ["2026-07-18"]),
    ]);

    expect(first).toBe(second);
    expect(upstream.getForecast).toHaveBeenCalledTimes(1);
  });

  it("expires cached entries", async () => {
    let now = 1_000;
    const upstream: WeatherProvider = { getForecast: vi.fn().mockResolvedValue(forecast()) };
    const service = createWeatherService(upstream, { cacheTtlMs: 100, now: () => now });

    await service.getForecast(coordinates, ["2026-07-18"]);
    now = 1_101;
    await service.getForecast(coordinates, ["2026-07-18"]);

    expect(upstream.getForecast).toHaveBeenCalledTimes(2);
  });
});

describe("Weather Service availability and concurrency", () => {
  it("returns a clear error when all requested dates are unavailable", async () => {
    const upstream: WeatherProvider = {
      getForecast: vi.fn().mockResolvedValue(
        forecast({ status: "unavailable", unavailableDates: ["2026-08-20"] }),
      ),
    };
    const service = createWeatherService(upstream);

    await expect(service.getForecast(coordinates, ["2026-08-20"])).rejects.toBeInstanceOf(
      ForecastUnavailableError,
    );
  });

  it("limits simultaneous upstream requests", async () => {
    let active = 0;
    let maximumActive = 0;
    const releases: Array<() => void> = [];
    const upstream: WeatherProvider = {
      getForecast: vi.fn().mockImplementation(async () => {
        active += 1;
        maximumActive = Math.max(maximumActive, active);
        await new Promise<void>((resolve) => releases.push(resolve));
        active -= 1;
        return forecast();
      }),
    };
    const service = createWeatherService(upstream, { maxConcurrency: 2 });
    const requests = [1, 2, 3].map((index) =>
      service.getForecast({ latitude: index, longitude: index }, ["2026-07-18"]),
    );
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());
    await vi.waitFor(() => expect(releases).toHaveLength(1));
    releases.splice(0).forEach((release) => release());
    await Promise.all(requests);

    expect(maximumActive).toBe(2);
  });
});
