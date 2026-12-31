import { describe, expect, it, vi } from "vitest";
import { ProviderError } from "./errors";
import type { RoutingProvider } from "./provider-ports";
import { createFallbackRouteEstimate, createRoutingService, normalizeRouteGeometry } from "./routing-service";
import type { DestinationCandidate } from "./types";

const origin = { latitude: 55.7558, longitude: 37.6173 };
const candidate: DestinationCandidate = {
  id: "kolomna",
  name: "Коломна",
  latitude: 55.0794,
  longitude: 38.7783,
  distanceKm: 100,
  source: "live",
};

describe("routing service", () => {
  it("returns a normalized road route and caches it", async () => {
    const primary: RoutingProvider = {
      estimate: vi.fn().mockResolvedValue({
        distanceKm: 121.34,
        durationMinutes: 129.6,
        source: "routing-provider",
        tollRubles: 80,
        geometry: [origin, { latitude: candidate.latitude, longitude: candidate.longitude }],
      }),
    };
    const service = createRoutingService(primary, { cacheTtlMs: 1000 });

    await expect(service.estimate(origin, candidate)).resolves.toEqual({
      distanceKm: 121.3,
      durationMinutes: 130,
      source: "routing-provider",
      tollRubles: 80,
      geometry: [origin, { latitude: candidate.latitude, longitude: candidate.longitude }],
    });
    await service.estimate(origin, candidate);

    expect(primary.estimate).toHaveBeenCalledTimes(1);
  });

  it("normalizes valid geometry and rejects malformed coordinates", () => {
    expect(normalizeRouteGeometry([origin, candidate])).toEqual([
      origin,
      { latitude: candidate.latitude, longitude: candidate.longitude },
    ]);
    expect(() => normalizeRouteGeometry([origin])).toThrow(ProviderError);
    expect(() => normalizeRouteGeometry([origin, { latitude: 95, longitude: 0 }])).toThrow(ProviderError);
  });

  it("uses an explicitly sourced fallback for provider and validation failures", async () => {
    const unavailable = createRoutingService({
      estimate: vi.fn().mockRejectedValue(new Error("offline")),
    });
    const invalid = createRoutingService({
      estimate: vi.fn().mockResolvedValue({ distanceKm: 0, durationMinutes: 0, source: "routing-provider" }),
    });

    expect(createFallbackRouteEstimate(candidate)).toEqual({
      distanceKm: 122,
      durationMinutes: 108,
      source: "estimate",
    });
    await expect(unavailable.estimate(origin, candidate)).resolves.toEqual(
      createFallbackRouteEstimate(candidate),
    );
    await expect(invalid.estimate(origin, candidate)).resolves.toEqual(
      createFallbackRouteEstimate(candidate),
    );
  });

  it("does not turn request cancellation into a fallback result", async () => {
    const cancelled = new ProviderError("REQUEST_CANCELLED", "cancelled", "osrm");
    const service = createRoutingService({ estimate: vi.fn().mockRejectedValue(cancelled) });

    await expect(service.estimate(origin, candidate)).rejects.toBe(cancelled);
  });

  it("limits concurrent calls to the primary provider", async () => {
    let active = 0;
    let peak = 0;
    const releases: Array<() => void> = [];
    const primary: RoutingProvider = {
      estimate: vi.fn().mockImplementation(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise<void>((resolve) => releases.push(resolve));
        active -= 1;
        return { distanceKm: 120, durationMinutes: 120, source: "routing-provider" as const };
      }),
    };
    const service = createRoutingService(primary, { maxConcurrency: 2, cacheTtlMs: 0 });
    const requests = [0, 1, 2, 3].map((index) =>
      service.estimate(origin, { ...candidate, id: String(index), longitude: candidate.longitude + index }),
    );

    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());
    await Promise.all(requests);

    expect(peak).toBe(2);
  });
});
