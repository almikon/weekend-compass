import { ProviderError } from "./errors";
import { estimateDriveMinutes, estimateRoadDistanceKm } from "./geo";
import type { RoutingProvider } from "./provider-ports";
import type { Coordinates, DestinationCandidate, RouteEstimate } from "./types";

export interface RoutingServiceOptions {
  maxConcurrency?: number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
  now?: () => number;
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
  const maxCacheEntries = Math.max(1, Math.floor(options.maxCacheEntries ?? 500));
  const now = options.now ?? Date.now;
  const cache = new Map<string, CacheEntry>();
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
    if (cacheTtlMs === 0) return;
    cache.delete(key);
    cache.set(key, { value, expiresAt: now() + cacheTtlMs });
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
        return cached.value;
      }
      if (cached) cache.delete(key);

      try {
        const route = await withConcurrency(() => primary.estimate(origin, candidate));
        const normalized = validateRoute(route);
        store(key, normalized);
        return normalized;
      } catch (error) {
        if (error instanceof ProviderError && error.code === "REQUEST_CANCELLED") throw error;
        const fallback = createFallbackRouteEstimate(candidate);
        store(key, fallback);
        return fallback;
      }
    },
  };
}
