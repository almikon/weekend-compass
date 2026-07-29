import { describe, expect, it, vi } from "vitest";
import { ProviderError } from "./errors";
import type { PlacesProvider } from "./provider-ports";
import {
  createAttractionsService,
  normalizeAttractionCategory,
  normalizeAttractions,
} from "./attractions-service";
import type { DestinationCandidate } from "./types";

const candidate: DestinationCandidate = {
  id: "kolomna",
  name: "Коломна",
  latitude: 55.0794,
  longitude: 38.7783,
  distanceKm: 115,
  source: "live",
};

describe("attraction normalization", () => {
  it("maps OpenTripMap kinds to stable domain categories", () => {
    expect(normalizeAttractionCategory(["natural", "interesting_places"])).toBe("nature");
    expect(normalizeAttractionCategory(["museums", "cultural"])).toBe("culture");
    expect(normalizeAttractionCategory(["architecture"])).toBe("city");
    expect(normalizeAttractionCategory(["other"])).toBeNull();
  });

  it("deduplicates, drops low-value entries, orders by activity and applies a limit", () => {
    const result = normalizeAttractions(
      [
        { name: " Кремль ", kinds: ["architecture"], distanceKm: 2 },
        { name: "КРЕМЛЬ!", kinds: ["architecture"], distanceKm: 1 },
        { name: "Без названия", kinds: ["museums"] },
        { name: "Лесной парк", kinds: ["natural"], distanceKm: 4 },
        { name: "Краеведческий музей", kinds: ["museums"], distanceKm: 0.5, quality: 80 },
        { name: "Мемориальная доска", kinds: ["historic", "memorial_plaque"], distanceKm: 0.1, quality: 100 },
      ],
      "nature",
      2,
    );

    expect(result).toEqual({
      items: [
        { name: "Лесной парк", category: "nature", distanceKm: 4, source: "opentripmap", quality: 50 },
        { name: "Краеведческий музей", category: "culture", distanceKm: 0.5, source: "opentripmap", quality: 80 },
      ],
      status: "partial",
    });
  });
});

describe("Attractions Service", () => {
  it("returns clearly labelled ideas for an empty provider response", async () => {
    const service = createAttractionsService({ findAttractions: vi.fn().mockResolvedValue([]) });
    const result = await service.findAttractions(candidate, "culture");

    expect(result.status).toBe("fallback");
    expect(result.items[0]).toMatchObject({ category: "culture", source: "fallback" });
    expect(result.items.every((item) => item.name.startsWith("Идея:"))).toBe(true);
  });

  it("keeps the direction usable when the provider fails", async () => {
    const service = createAttractionsService({
      findAttractions: vi.fn().mockRejectedValue(new Error("offline")),
    });

    const result = await service.findAttractions(candidate, "city");
    expect(result.status).toBe("fallback");
    expect(result.items[0]).toMatchObject({ category: "city", source: "fallback" });
  });

  it("does not suppress request cancellation", async () => {
    const cancelled = new ProviderError("REQUEST_CANCELLED", "cancelled", "opentripmap");
    const service = createAttractionsService({
      findAttractions: vi.fn().mockRejectedValue(cancelled),
    });

    await expect(service.findAttractions(candidate, "nature")).rejects.toBe(cancelled);
  });

  it("limits provider concurrency", async () => {
    let active = 0;
    let peak = 0;
    const releases: Array<() => void> = [];
    const primary: PlacesProvider = {
      findAttractions: vi.fn().mockImplementation(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await new Promise<void>((resolve) => releases.push(resolve));
        active -= 1;
        return [{ name: "Музей", kinds: ["museums"] }];
      }),
    };
    const service = createAttractionsService(primary, { maxConcurrency: 2, cacheTtlMs: 0 });
    const requests = [0, 1, 2, 3].map((index) =>
      service.findAttractions(
        { ...candidate, id: String(index), longitude: candidate.longitude + index },
        "culture",
      ),
    );

    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());
    await vi.waitFor(() => expect(releases).toHaveLength(2));
    releases.splice(0).forEach((release) => release());
    await Promise.all(requests);

    expect(peak).toBe(2);
  });

  it("deduplicates in-flight requests and uses a bounded TTL cache", async () => {
    let now = 0;
    const primary: PlacesProvider = {
      findAttractions: vi.fn().mockResolvedValue([{ name: "Музей", kinds: ["museums"] }]),
    };
    const service = createAttractionsService(primary, {
      cacheTtlMs: 100,
      maxCacheEntries: 1,
      now: () => now,
    });

    await Promise.all([
      service.findAttractions(candidate, "culture"),
      service.findAttractions(candidate, "culture"),
    ]);
    await service.findAttractions(candidate, "culture");
    expect(primary.findAttractions).toHaveBeenCalledTimes(1);

    await service.findAttractions({ ...candidate, longitude: 39 }, "culture");
    await service.findAttractions(candidate, "culture");
    expect(primary.findAttractions).toHaveBeenCalledTimes(3);

    now = 101;
    await service.findAttractions(candidate, "culture");
    expect(primary.findAttractions).toHaveBeenCalledTimes(4);
  });
});
