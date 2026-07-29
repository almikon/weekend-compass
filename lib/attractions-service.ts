import { ProviderError } from "./errors";
import type { AttractionsProvider, PlaceCandidate, PlacesProvider } from "./provider-ports";
import type {
  Activity,
  Attraction,
  AttractionCategory,
  AttractionResult,
  DestinationCandidate,
} from "./types";
import type { CachePort } from "./cache/cache-port";
import { cacheKeys } from "./cache/keys";
import { readThrough } from "./cache/read-through";
import { attractionResultSchema } from "./cache/schemas";
import { recordCacheMetric } from "./cache/metrics";

export interface AttractionsServiceOptions {
  maxConcurrency?: number;
  cacheTtlMs?: number;
  fallbackCacheTtlMs?: number;
  maxCacheEntries?: number;
  limit?: number;
  now?: () => number;
  l2Cache?: CachePort;
}

interface CacheEntry {
  expiresAt: number;
  value: AttractionResult;
}

const CATEGORY_KINDS: Record<AttractionCategory, string[]> = {
  nature: [
    "natural",
    "nature",
    "parks",
    "gardens",
    "beaches",
    "water",
    "geological_formations",
    "islands",
    "view_points",
  ],
  culture: [
    "museums",
    "museum",
    "cultural",
    "theatres_and_entertainments",
    "theatre",
    "historic",
    "heritage",
    "religion",
    "monuments_and_memorials",
  ],
  city: [
    "architecture",
    "urban_environment",
    "interesting_places",
    "amusements",
    "foods",
    "shops",
    "squares",
  ],
};

const LOW_VALUE_NAMES = new Set([
  "unknown",
  "unnamed",
  "no name",
  "без названия",
  "неизвестно",
  "достопримечательность",
  "достопримечательности",
  "attraction",
  "attractions",
  "аттракцион",
  "аттракционы",
  "мемориальная доска",
  "memorial plaque",
  "памятник",
  "monument",
]);

function cacheKey(candidate: DestinationCandidate, activity: Activity): string {
  return `${candidate.latitude.toFixed(5)}:${candidate.longitude.toFixed(5)}:${activity}`;
}

function normalizedNameKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLocaleLowerCase("ru-RU")
    .replace(/[\p{P}\p{S}\s]+/gu, "")
    .trim();
}

export function normalizeAttractionCategory(kinds: string[]): AttractionCategory | null {
  const normalizedKinds = kinds.map((kind) => kind.trim().toLowerCase()).filter(Boolean);
  for (const category of ["nature", "culture", "city"] as const) {
    if (
      normalizedKinds.some((kind) =>
        CATEGORY_KINDS[category].some((knownKind) =>
          kind === knownKind || kind.includes(knownKind),
        ),
      )
    ) {
      return category;
    }
  }
  return null;
}

function fallbackIdeas(candidate: DestinationCandidate, activity: Activity): AttractionResult {
  const ideas: Attraction[] = [
    {
      name: `Идея: найти природный маршрут рядом с ${candidate.name}`,
      category: "nature",
      source: "fallback",
    },
    {
      name: `Идея: прогуляться по центру ${candidate.name}`,
      category: "city",
      source: "fallback",
    },
    {
      name: `Идея: проверить афишу музеев ${candidate.name}`,
      category: "culture",
      source: "fallback",
    },
  ];
  return {
    items: ideas.sort((a, b) => Number(b.category === activity) - Number(a.category === activity)),
    status: "fallback",
  };
}

export function normalizeAttractions(
  candidates: PlaceCandidate[],
  activity: Activity,
  limit = 5,
): AttractionResult {
  const seen = new Set<string>();
  const items: Attraction[] = [];
  let rejected = 0;

  for (const candidate of candidates) {
    const name = candidate.name.trim().replace(/\s+/g, " ");
    const key = normalizedNameKey(name);
    const category = normalizeAttractionCategory(candidate.kinds);
    const quality = Math.round(Math.min(100, Math.max(0, candidate.quality ?? 50)));
    const isPlaque = candidate.kinds.some((kind) =>
      ["memorial_plaque", "plaque", "blue_plaque"].includes(kind.toLocaleLowerCase("en-US")),
    );
    if (!name || !key || LOW_VALUE_NAMES.has(name.toLocaleLowerCase("ru-RU")) || isPlaque || quality < 20 || !category || seen.has(key)) {
      rejected += 1;
      continue;
    }
    seen.add(key);
    items.push({
      name,
      category,
      distanceKm:
        candidate.distanceKm === undefined
          ? undefined
          : Math.round(candidate.distanceKm * 10) / 10,
      source: candidate.source ?? "opentripmap",
      quality,
    });
  }

  items.sort(
    (a, b) =>
      Number(b.category === activity) - Number(a.category === activity) ||
      (b.quality ?? 50) - (a.quality ?? 50) ||
      (a.distanceKm ?? Number.POSITIVE_INFINITY) - (b.distanceKm ?? Number.POSITIVE_INFINITY) ||
      a.name.localeCompare(b.name, "ru"),
  );
  const limited = items.slice(0, Math.max(1, limit));
  return {
    items: limited,
    status: rejected > 0 ? "partial" : "live",
  };
}

export function createAttractionsService(
  primary: PlacesProvider,
  options: AttractionsServiceOptions = {},
): AttractionsProvider {
  const maxConcurrency = Math.max(1, Math.floor(options.maxConcurrency ?? 3));
  const cacheTtlMs = Math.max(0, options.cacheTtlMs ?? 30 * 60 * 1000);
  const fallbackCacheTtlMs = Math.max(0, options.fallbackCacheTtlMs ?? 5 * 60 * 1000);
  const maxCacheEntries = Math.max(1, Math.floor(options.maxCacheEntries ?? 500));
  const limit = Math.max(1, Math.floor(options.limit ?? 5));
  const now = options.now ?? Date.now;
  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<AttractionResult>>();
  const queue: Array<() => void> = [];
  let active = 0;

  async function withConcurrency<T>(operation: () => Promise<T>): Promise<T> {
    if (active >= maxConcurrency) await new Promise<void>((resolve) => queue.push(resolve));
    active += 1;
    try {
      return await operation();
    } finally {
      active -= 1;
      queue.shift()?.();
    }
  }

  function store(key: string, value: AttractionResult) {
    const ttl = value.status === "fallback" ? fallbackCacheTtlMs : cacheTtlMs;
    if (ttl === 0) return;
    cache.delete(key);
    cache.set(key, { value, expiresAt: now() + ttl });
    while (cache.size > maxCacheEntries) {
      const oldest = cache.keys().next().value as string | undefined;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  return {
    async findAttractions(candidate, activity) {
      const key = cacheKey(candidate, activity);
      const cached = cache.get(key);
      if (cached && cached.expiresAt > now()) {
        cache.delete(key);
        cache.set(key, cached);
        recordCacheMetric("places", "hit");
        recordCacheMetric("places", "providerCallSaved");
        return cached.value;
      }
      if (cached) { cache.delete(key); recordCacheMetric("places", "stale"); }

      const existing = inFlight.get(key);
      if (existing) {
        recordCacheMetric("places", "providerCallSaved");
        return existing;
      }

      const request = (async () => {
        try {
          const load = async () => {
            const raw = await withConcurrency(() => primary.findAttractions(candidate));
            const normalized = normalizeAttractions(raw, activity, limit);
            return normalized.items.length ? normalized : fallbackIdeas(candidate, activity);
          };
          const result = options.l2Cache ? await readThrough({
            cache: options.l2Cache,
            kind: "places",
            key: cacheKeys.places(candidate.latitude, candidate.longitude, activity),
            ttlMs: (value) => value.status === "fallback" ? fallbackCacheTtlMs : cacheTtlMs,
            staleIfErrorTtlMs: 7 * 24 * 60 * 60 * 1000,
            shouldServeStale: (error) =>
              !(error instanceof ProviderError && error.code === "REQUEST_CANCELLED"),
            schema: attractionResultSchema,
            load,
          }) : await load();
          if (result.status === "fallback") recordCacheMetric("places", "fallback");
          store(key, result);
          return result;
        } catch (error) {
          if (error instanceof ProviderError && error.code === "REQUEST_CANCELLED") throw error;
          const fallback = fallbackIdeas(candidate, activity);
          recordCacheMetric("places", "fallback");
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
