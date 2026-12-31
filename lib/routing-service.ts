import { ProviderError } from "./errors";
import { estimateDriveMinutes, estimateRoadDistanceKm } from "./geo";
import type { RoutingProvider } from "./provider-ports";
import type { Coordinates, DestinationCandidate, RouteEstimate } from "./types";
import type { CachePort } from "./cache/cache-port";
import { cacheKeys } from "./cache/keys";
import { readThrough } from "./cache/read-through";
import { routeSchema } from "./cache/schemas";
import { recordCacheMetric } from "./cache/metrics";

export interface RoutingServiceOptions {
  maxConcurrency?: number;
  cacheTtlMs?: number;
  fallbackCacheTtlMs?: number;
  maxCacheEntries?: number;
  now?: () => number;
  l2Cache?: CachePort;
}

interface CacheEntry {
  expiresAt: number;
  value: RouteEstimate;
}

function routeKey(origin: Coordinates, candidate: DestinationCandidate): string {
  return [origin.latitude, origin.longitude, candidate.latitude, candidate.longitude]
    .map((value) => value.toFixed(5))
    .join(":");
}

function validateRoute(route: RouteEstimate): RouteEstimate {
  if (
    !Number.isFinite(route.distanceKm) ||
    route.distanceKm <= 0 ||
    !Number.isFinite(route.durationMinutes) ||
    route.durationMinutes <= 0
  ) {
    throw new ProviderError(
      "INVALID_PROVIDER_RESPONSE",
      "routing provider returned an invalid route",
      "routing-provider",
    );
  }
  return {
    distanceKm: Math.round(route.distanceKm * 10) / 10,
    durationMinutes: Math.max(1, Math.round(route.durationMinutes)),
    ...(route.tollRubles !== undefined && Number.isSafeInteger(route.tollRubles) && route.tollRubles >= 0
      ? { tollRubles: route.tollRubles } : {}),
    source: "routing-provider",
    geometry: normalizeRouteGeometry(route.geometry),
  };
}

export function normalizeRouteGeometry(geometry: Coordinates[] | undefined): Coordinates[] | undefined {
  if (geometry === undefined) return undefined;
  if (geometry.length < 2 || geometry.length > 10_000 || geometry.some((point) =>
    !Number.isFinite(point.latitude)
    || !Number.isFinite(point.longitude)
    || point.latitude < -90
    || point.latitude > 90
    || point.longitude < -180
    || point.longitude > 180
  )) {
    throw new ProviderError(
      "INVALID_PROVIDER_RESPONSE",
      "routing provider returned an invalid route geometry",
      "routing-provider",
    );
  }
  return geometry.map((point) => ({ latitude: point.latitude, longitude: point.longitude }));
}

export function createFallbackRouteEstimate(candidate: DestinationCandidate): RouteEstimate {
  return {
    distanceKm: estimateRoadDistanceKm(candidate.distanceKm),
    durationMinutes: estimateDriveMinutes(candidate.distanceKm),
    source: "estimate",
  };
}

export function createRoutingService(
  primary: RoutingProvider,
  options: RoutingServiceOptions = {},
): RoutingProvider {
  const maxConcurrency = Math.max(1, Math.floor(options.maxConcurrency ?? 3));
  const cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 30 * 60 * 1000);
  const fallbackCacheTtlMs = Math.max(0, options.fallbackCacheTtlMs ?? 5 * 60 * 1000);
  const maxCacheEntries = Math.max(1, Math.floor(options.maxCacheEntries ?? 500));
  const now = options.now ?? Date.now;
  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<RouteEstimate>>();
  const queue: Array<() => void> = [];
  let active = 0;

  async function withConcurrency<T>(operation: () => Promise<T>): Promise<T> {
    if (active >= maxConcurrency) {
      await new Promise<void>((resolve) => queue.push(resolve));
    }
    active += 1;
    try {
      return await operation();
    } finally {
      active -= 1;
      queue.shift()?.();
    }
  }

  function store(key: string, value: RouteEstimate) {
    const ttlMs = value.source === "estimate" ? fallbackCacheTtlMs : cacheTtlMs;
    if (ttlMs === 0) return;
    cache.delete(key);
    cache.set(key, { value, expiresAt: now() + ttlMs });
    while (cache.size > maxCacheEntries) {
      const oldestKey = cache.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
  }

  return {
    async estimate(origin, candidate) {
      const key = routeKey(origin, candidate);
      const cached = cache.get(key);
      if (cached && cached.expiresAt > now()) {
        cache.delete(key);
        cache.set(key, cached);
        recordCacheMetric("route", "hit");
        recordCacheMetric("route", "providerCallSaved");
        return cached.value;
      }
      if (cached) { cache.delete(key); recordCacheMetric("route", "stale"); }

      const activeRequest = inFlight.get(key);
      if (activeRequest) {
        recordCacheMetric("route", "providerCallSaved");
        return activeRequest;
      }

      const request = (async () => {
        try {
          const route = await withConcurrency(() => options.l2Cache ? readThrough({
            cache: options.l2Cache,
            kind: "route",
            key: cacheKeys.route(origin.latitude, origin.longitude, candidate.latitude, candidate.longitude),
            ttlMs: cacheTtlMs,
            schema: routeSchema,
            load: () => primary.estimate(origin, candidate),
          }) : primary.estimate(origin, candidate));
          const normalized = validateRoute(route);
          store(key, normalized);
          return normalized;
        } catch (error) {
          if (error instanceof ProviderError && error.code === "REQUEST_CANCELLED") throw error;
          const fallback = createFallbackRouteEstimate(candidate);
          recordCacheMetric("route", "fallback");
          store(key, fallback);
          return fallback;
        } finally {
          inFlight.delete(key);
        }
      })();
      inFlight.set(key, request);
      return request;
    },
  };
}
