import { ForecastUnavailableError } from "./errors";
import type { WeatherProvider } from "./provider-ports";
import type { Coordinates, NormalizedForecast } from "./types";
import type { CachePort } from "./cache/cache-port";
import { cacheKeys } from "./cache/keys";
import { readThrough } from "./cache/read-through";
import { forecastSchema } from "./cache/schemas";
import { recordCacheMetric } from "./cache/metrics";

export interface WeatherServiceOptions {
  maxConcurrency?: number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  now?: () => number;
  l2Cache?: CachePort;
}

interface CacheEntry {
  expiresAt: number;
  value: Promise<NormalizedForecast>;
}

class Semaphore {
  private active = 0;
  private readonly queue: Array<() => void> = [];

  constructor(private readonly limit: number) {}

  async run<T>(operation: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) {
      await new Promise<void>((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return await operation();
    } finally {
      this.active -= 1;
      this.queue.shift()?.();
    }
  }
}

function cacheKey(coordinates: Coordinates, requestedDates: string[]): string {
  return `${coordinates.latitude.toFixed(4)},${coordinates.longitude.toFixed(4)}|${[...requestedDates].sort().join(",")}`;
}

export function createWeatherService(
  upstream: WeatherProvider,
  options: WeatherServiceOptions = {},
): WeatherProvider & { clearCache(): void } {
  const cache = new Map<string, CacheEntry>();
  const now = options.now ?? Date.now;
  const cacheTtlMs = options.cacheTtlMs ?? 5 * 60 * 1000;
  const maxCacheEntries = Math.max(1, options.maxCacheEntries ?? 500);
  const semaphore = new Semaphore(Math.max(1, options.maxConcurrency ?? 5));

  return {
    async getForecast(coordinates, requestedDates) {
      const key = cacheKey(coordinates, requestedDates);
      const cached = cache.get(key);
      if (cached && cached.expiresAt > now()) {
        recordCacheMetric("weather", "hit");
        recordCacheMetric("weather", "providerCallSaved");
        return cached.value;
      }
      if (cached) { cache.delete(key); recordCacheMetric("weather", "stale"); }

      const load = async () => {
        const forecast = await upstream.getForecast(coordinates, requestedDates);
        if (forecast.status === "unavailable") {
          throw new ForecastUnavailableError(forecast.unavailableDates.length ? forecast.unavailableDates : requestedDates);
        }
        return forecast;
      };
      const value = semaphore.run(() => options.l2Cache ? readThrough({
        cache: options.l2Cache,
        kind: "weather",
        key: cacheKeys.weather(coordinates.latitude, coordinates.longitude, requestedDates),
        ttlMs: cacheTtlMs,
        schema: forecastSchema,
        load,
      }) : load());
      if (cache.size >= maxCacheEntries) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(key, { expiresAt: now() + cacheTtlMs, value });
      value.catch(() => cache.delete(key));
      return value;
    },
    clearCache() {
      cache.clear();
    },
  };
}
