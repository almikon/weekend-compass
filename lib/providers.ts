import { z } from "zod";
import { generateCandidates, type RawCandidate } from "./candidate-generator";
import { getCandidateGeneratorDefaults, getServerConfig } from "./config";
import { ProviderError } from "./errors";
import { fallbackCandidateCatalog } from "./fallback";
import { httpClient, type HttpClient, type RetryPolicy } from "./http";
import type {
  CandidateProvider,
  GeocodingProvider,
  PlacesProvider,
  PlaceCandidate,
  RoutingProvider,
  WeatherProvider,
} from "./provider-ports";
import { describeWeather } from "./weather";
import { createWeatherService } from "./weather-service";
import { createRoutingService } from "./routing-service";
import { createAttractionsService } from "./attractions-service";
import { getRequestSignal } from "./request-context";
import { logServer } from "./logger";
import { getSharedCache } from "./cache/redis-cache";
import { cacheKeys } from "./cache/keys";
import { readThrough } from "./cache/read-through";
import { candidatesSchema, geocodingResultsSchema } from "./cache/schemas";
import { recordCacheMetric } from "./cache/metrics";
import { haversineKm } from "./geo";
import { CooldownCircuit } from "./circuit-breaker";
import type {
  Coordinates,
  DailyForecast,
  DestinationCandidate,
  GeocodingResult,
  NormalizedForecast,
} from "./types";

async function fetchProviderJson(
  url: string,
  provider: string,
  init: RequestInit = {},
  timeoutMs = 9000,
  retry?: false | Partial<RetryPolicy>,
  client: HttpClient = httpClient,
): Promise<unknown> {
  return client.requestJson({
    url,
    provider,
    ...init,
    headers: { "User-Agent": getServerConfig().userAgent, ...(init.headers ?? {}) },
    timeoutMs,
    maxResponseBytes: 1_000_000,
    retry,
    revalidateSeconds: init.cache === "no-store" ? undefined : 1800,
    signal: getRequestSignal(),
  });
}

function parseProviderResponse<T>(schema: z.ZodType<T>, input: unknown, provider: string): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ProviderError("INVALID_PROVIDER_RESPONSE", `${provider} returned an unexpected response`, provider, {
      cause: result.error,
    });
  }
  return result.data;
}

const geocodingResponseSchema = z.object({
  results: z
    .array(
      z.object({
        id: z.union([z.number(), z.string()]).optional(),
        name: z.string().optional(),
        country: z.string().optional(),
        admin1: z.string().optional(),
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
      }),
    )
    .optional(),
});

const overpassResponseSchema = z.object({
  elements: z.array(
    z.object({
      id: z.number(),
      lat: z.number().finite().min(-90).max(90),
      lon: z.number().finite().min(-180).max(180),
      tags: z.record(z.string(), z.string()).optional(),
    }),
  ),
});

const overpassPlacesResponseSchema = z.object({
  elements: z.array(
    z.object({
      id: z.number(),
      lat: z.number().finite().min(-90).max(90).optional(),
      lon: z.number().finite().min(-180).max(180).optional(),
      center: z.object({
        lat: z.number().finite().min(-90).max(90),
        lon: z.number().finite().min(-180).max(180),
      }).optional(),
      tags: z.record(z.string(), z.string()).optional(),
    }),
  ),
});

const dailyForecastSchema = z.object({
  time: z.array(z.string()),
  weather_code: z.array(z.number().finite().nullable()),
  temperature_2m_max: z.array(z.number().finite().nullable()),
  temperature_2m_min: z.array(z.number().finite().nullable()),
  precipitation_sum: z.array(z.number().finite().nullable()),
  precipitation_probability_max: z.array(z.number().finite().nullable()),
  wind_speed_10m_max: z.array(z.number().finite().nullable()),
  cloud_cover_mean: z.array(z.number().finite().nullable()),
});

const hourlyForecastSchema = z.object({
  time: z.array(z.string()),
  temperature_2m: z.array(z.number().finite().nullable()),
  precipitation: z.array(z.number().finite().nullable()),
  precipitation_probability: z.array(z.number().finite().nullable()),
  wind_speed_10m: z.array(z.number().finite().nullable()),
  cloud_cover: z.array(z.number().finite().nullable()),
  weather_code: z.array(z.number().finite().nullable()),
});

const weatherResponseSchema = z.object({
  timezone: z.string().default("UTC"),
  utc_offset_seconds: z.number().int().default(0),
  daily: dailyForecastSchema,
  hourly: hourlyForecastSchema.optional(),
});

const openTripMapResponseSchema = z.array(
  z.object({
    name: z.string().optional(),
    kinds: z.string().optional(),
    dist: z.number().finite().nonnegative().optional(),
    rate: z.number().finite().min(0).max(3).optional(),
    wikidata: z.string().optional(),
  }),
);

const osrmRouteResponseSchema = z.object({
  code: z.string(),
  routes: z
    .array(
      z.object({
        distance: z.number().finite().positive(),
        duration: z.number().finite().positive(),
        geometry: z.object({
          type: z.literal("LineString"),
          coordinates: z.array(z.tuple([
            z.number().finite().min(-180).max(180),
            z.number().finite().min(-90).max(90),
          ])).min(2).max(10_000),
        }).optional(),
      }),
    )
    .optional(),
});

export function adaptGeocodingResponse(input: unknown): GeocodingResult[] {
  const data = parseProviderResponse(geocodingResponseSchema, input, "open-meteo-geocoding");
  return (data.results ?? []).map((item) => ({
    id: String(item.id ?? `${item.latitude}-${item.longitude}`),
    name: item.name ?? "Неизвестное место",
    country: item.country ?? "",
    admin1: item.admin1 ?? "",
    latitude: item.latitude,
    longitude: item.longitude,
  }));
}

export function adaptOverpassResponse(
  input: unknown,
): RawCandidate[] {
  const data = parseProviderResponse(overpassResponseSchema, input, "overpass");
  return data.elements
    .filter((item) => item.tags?.name)
    .map((item) => ({
      id: String(item.id),
      name: item.tags?.["name:ru"] ?? item.tags?.name ?? "Без названия",
      country: item.tags?.["addr:country"],
      latitude: item.lat,
      longitude: item.lon,
      source: "live" as const,
      placeType:
        item.tags?.place === "city" || item.tags?.place === "town"
          ? item.tags.place
          : item.tags?.boundary === "administrative"
            ? ("administrative" as const)
            : ("unknown" as const),
      population: item.tags?.population && Number.isFinite(Number(item.tags.population))
        ? Number(item.tags.population)
        : undefined,
    }));
}

export function adaptWeatherResponse(input: unknown, requestedDates: string[]): NormalizedForecast {
  const data = parseProviderResponse(weatherResponseSchema, input, "open-meteo-forecast");
  const expectedLength = data.daily.time.length;
  const arrays = [
    data.daily.weather_code,
    data.daily.temperature_2m_max,
    data.daily.temperature_2m_min,
    data.daily.precipitation_sum,
    data.daily.precipitation_probability_max,
    data.daily.wind_speed_10m_max,
    data.daily.cloud_cover_mean,
  ];
  if (arrays.some((values) => values.length !== expectedLength)) {
    throw new ProviderError(
      "INVALID_PROVIDER_RESPONSE",
      "open-meteo-forecast returned inconsistent daily arrays",
      "open-meteo-forecast",
    );
  }

  const wanted = new Set(requestedDates);
  const days: DailyForecast[] = data.daily.time
    .map((date, index) => ({
      date,
      minTemperature:
        data.daily.temperature_2m_min[index] === null
          ? null
          : Math.round(data.daily.temperature_2m_min[index]),
      maxTemperature:
        data.daily.temperature_2m_max[index] === null
          ? null
          : Math.round(data.daily.temperature_2m_max[index]),
      rainProbability:
        data.daily.precipitation_probability_max[index] === null
          ? null
          : Math.round(data.daily.precipitation_probability_max[index]),
      precipitation:
        data.daily.precipitation_sum[index] === null
          ? null
          : Number(data.daily.precipitation_sum[index].toFixed(1)),
      windSpeed:
        data.daily.wind_speed_10m_max[index] === null
          ? null
          : Math.round(data.daily.wind_speed_10m_max[index]),
      cloudCover:
        data.daily.cloud_cover_mean[index] === null
          ? null
          : Math.round(data.daily.cloud_cover_mean[index]),
      weatherCode: data.daily.weather_code[index],
      description: describeWeather(data.daily.weather_code[index]),
    }))
    .filter((day) => wanted.has(day.date));

  const hourly = data.hourly;
  if (hourly) {
    const hourlyLength = hourly.time.length;
    const hourlyArrays = [
      hourly.temperature_2m,
      hourly.precipitation,
      hourly.precipitation_probability,
      hourly.wind_speed_10m,
      hourly.cloud_cover,
      hourly.weather_code,
    ];
    if (hourlyArrays.some((values) => values.length !== hourlyLength)) {
      throw new ProviderError(
        "INVALID_PROVIDER_RESPONSE",
        "open-meteo-forecast returned inconsistent hourly arrays",
        "open-meteo-forecast",
      );
    }
  }

  const hours = (hourly?.time ?? [])
    .map((localTime, index) => ({
      localTime,
      temperature: hourly?.temperature_2m[index] ?? null,
      precipitation: hourly?.precipitation[index] ?? null,
      rainProbability: hourly?.precipitation_probability[index] ?? null,
      windSpeed: hourly?.wind_speed_10m[index] ?? null,
      cloudCover: hourly?.cloud_cover[index] ?? null,
      weatherCode: hourly?.weather_code[index] ?? null,
    }))
    .filter((hour) => wanted.has(hour.localTime.slice(0, 10)));
  const availableDates = new Set(days.map((day) => day.date));
  const unavailableDates = requestedDates.filter((date) => !availableDates.has(date));
  const hasMissingValues = days.some((day) =>
    [
      day.minTemperature,
      day.maxTemperature,
      day.rainProbability,
      day.precipitation,
      day.windSpeed,
      day.cloudCover,
      day.weatherCode,
    ].some((value) => value === null),
  );
  const status = days.length === 0 ? "unavailable" : unavailableDates.length || hasMissingValues ? "partial" : "available";

  return {
    timezone: data.timezone,
    utcOffsetSeconds: data.utc_offset_seconds,
    status,
    days,
    hours,
    unavailableDates,
  };
}

export function adaptOpenTripMapResponse(input: unknown): PlaceCandidate[] {
  const data = parseProviderResponse(openTripMapResponseSchema, input, "opentripmap");
  return data.map((item) => ({
    name: item.name ?? "",
    kinds: item.kinds?.split(",").map((kind) => kind.trim()).filter(Boolean) ?? [],
    distanceKm: item.dist === undefined ? undefined : item.dist / 1000,
    quality: Math.min(100, 40 + (item.rate ?? 1) * 15 + (item.wikidata ? 15 : 0)),
  }));
}

function overpassPlaceKinds(tags: Record<string, string>): string[] {
  const kinds = new Set<string>();
  if (tags.tourism) {
    kinds.add(tags.tourism);
    if (tags.tourism === "museum") kinds.add("museums");
    if (tags.tourism === "gallery") kinds.add("cultural");
    if (tags.tourism === "viewpoint") kinds.add("view_points");
    if (["attraction", "information"].includes(tags.tourism)) kinds.add("interesting_places");
    if (["zoo", "theme_park"].includes(tags.tourism)) kinds.add("amusements");
  }
  if (tags.historic) {
    kinds.add("historic");
    kinds.add(tags.historic);
    if (tags.memorial) kinds.add(`memorial_${tags.memorial}`);
    if (tags["memorial:type"]) kinds.add(`memorial_${tags["memorial:type"]}`);
  }
  if (tags.leisure) {
    kinds.add(tags.leisure);
    if (tags.leisure === "park") kinds.add("parks");
    if (tags.leisure === "garden") kinds.add("gardens");
    if (tags.leisure === "nature_reserve") kinds.add("nature");
  }
  if (tags.natural) kinds.add("natural");
  if (tags.amenity === "theatre") kinds.add("theatre");
  if (tags.amenity === "arts_centre") kinds.add("cultural");
  return [...kinds];
}

function overpassPlaceQuality(tags: Record<string, string>, kinds: string[]): number {
  let quality = 35;
  if (tags.wikipedia) quality += 25;
  if (tags.wikidata) quality += 20;
  if (tags.heritage || tags["heritage:operator"]) quality += 10;
  if (tags.website) quality += 5;
  if (["museum", "gallery", "zoo", "theme_park"].includes(tags.tourism ?? "")) quality += 20;
  if (["park", "garden", "nature_reserve"].includes(tags.leisure ?? "")) quality += 18;
  if (["castle", "manor", "fort", "archaeological_site"].includes(tags.historic ?? "")) quality += 18;
  if (["peak", "waterfall", "beach"].includes(tags.natural ?? "")) quality += 15;
  if (tags.tourism === "attraction" && kinds.length <= 2) quality -= 10;
  if (["memorial", "monument"].includes(tags.historic ?? "")) quality -= 15;
  if (kinds.some((kind) => ["memorial_plaque", "plaque", "blue_plaque"].includes(kind))) quality = 0;
  return Math.min(100, Math.max(0, quality));
}

export function adaptOverpassPlacesResponse(
  input: unknown,
  origin: Coordinates,
): PlaceCandidate[] {
  const data = parseProviderResponse(overpassPlacesResponseSchema, input, "overpass");
  return data.elements.flatMap((item) => {
    const tags = item.tags ?? {};
    const name = tags["name:ru"] ?? tags.name;
    const latitude = item.lat ?? item.center?.lat;
    const longitude = item.lon ?? item.center?.lon;
    const kinds = overpassPlaceKinds(tags);
    if (!name || latitude === undefined || longitude === undefined || kinds.length === 0) return [];
    const quality = overpassPlaceQuality(tags, kinds);
    if (quality < 20) return [];
    return [{
      name,
      kinds,
      distanceKm: haversineKm(origin, { latitude, longitude }),
      source: "openstreetmap" as const,
      quality,
    }];
  });
}

const overpassCircuit = new CooldownCircuit(60_000);

async function fetchOverpassJson(
  query: string,
  timeoutMs: number,
  client: HttpClient = httpClient,
): Promise<unknown> {
  if (overpassCircuit.isOpen()) {
    throw new ProviderError("PROVIDER_UNAVAILABLE", "overpass is temporarily paused after a recent failure", "overpass");
  }
  try {
    return await fetchProviderJson(
      `${getServerConfig().overpassApiBaseUrl}/api/interpreter`,
      "overpass",
      { method: "POST", body: new URLSearchParams({ data: query }) },
      timeoutMs,
      { maxAttempts: 1, retryableMethods: new Set(["POST"]) },
      client,
    );
  } catch (error) {
    if (!(error instanceof ProviderError && error.code === "REQUEST_CANCELLED")) overpassCircuit.trip();
    throw error;
  }
}

export function adaptOsrmRouteResponse(input: unknown) {
  const data = parseProviderResponse(osrmRouteResponseSchema, input, "osrm");
  const route = data.routes?.[0];
  if (data.code !== "Ok" || !route) {
    throw new ProviderError("PROVIDER_UNAVAILABLE", "osrm could not find a driving route", "osrm");
  }
  return {
    distanceKm: Math.round((route.distance / 1000) * 10) / 10,
    durationMinutes: Math.max(1, Math.round(route.duration / 60)),
    source: "routing-provider" as const,
    geometry: route.geometry?.coordinates.map(([longitude, latitude]) => ({ latitude, longitude })),
  };
}

export const geocodingProvider: GeocodingProvider = {
  async search(query) {
    return readThrough({
      cache: getSharedCache(), kind: "geocode", key: cacheKeys.geocode(query),
      ttlMs: (value) => value.length ? 24 * 60 * 60 * 1000 : 5 * 60 * 1000,
      schema: geocodingResultsSchema,
      load: async () => {
        const params = new URLSearchParams({ name: query, count: "8", language: "ru", format: "json" });
        return adaptGeocodingResponse(await fetchProviderJson(`${getServerConfig().geocodingApiBaseUrl}/v1/search?${params}`, "open-meteo-geocoding"));
      },
    });
  },
};

export const candidateProvider: CandidateProvider = {
  async find(origin, radiusKm) {
    try {
      return await readThrough({
        cache: getSharedCache(),
        kind: "candidates",
        key: cacheKeys.candidates(origin.latitude, origin.longitude, radiusKm),
        ttlMs: 24 * 60 * 60 * 1000,
        staleIfErrorTtlMs: 14 * 24 * 60 * 60 * 1000,
        shouldServeStale: (error) =>
          !(error instanceof ProviderError && error.code === "REQUEST_CANCELLED"),
        schema: candidatesSchema,
        load: async () => {
          const radiusMeters = Math.round(radiusKm * 1000);
          const query = `[out:json][timeout:7];(
            node["place"~"city|town"](around:${radiusMeters},${origin.latitude},${origin.longitude});
          );out tags center 100;`;
          const data = await fetchOverpassJson(query, 8_000);
          const defaults = getCandidateGeneratorDefaults();
          const result = generateCandidates(adaptOverpassResponse(data), origin, {
            radiusKm,
            minDistanceKm: Math.max(20, radiusKm * 0.12),
            minPopulation: defaults.minPopulation,
            maxCandidates: defaults.maxCandidates,
            geographicSectors: defaults.geographicSectors,
          });
          logServer("info", "candidate_generation_completed", { ...result.diagnostics });
          return result.candidates;
        },
      });
    } catch (error) {
      const defaults = getCandidateGeneratorDefaults();
      const fallbackInput: RawCandidate[] = fallbackCandidateCatalog(origin).map((item) => ({
        id: `${item.latitude}-${item.longitude}`,
        name: item.name,
        country: item.country,
        latitude: item.latitude,
        longitude: item.longitude,
        source: "fallback" as const,
        placeType: "city" as const,
      }));
      const result = generateCandidates(fallbackInput, origin, {
        radiusKm,
        minDistanceKm: Math.max(20, radiusKm * 0.12),
        minPopulation: defaults.minPopulation,
        maxCandidates: defaults.maxCandidates,
        geographicSectors: defaults.geographicSectors,
      });
      logServer("warn", "candidate_generation_fallback", {
        ...result.diagnostics,
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
      recordCacheMetric("candidates", "fallback");
      return result.candidates;
    }
  },
};

export const openMeteoWeatherProvider: WeatherProvider = {
  async getForecast(coordinates, requestedDates) {
    const params = new URLSearchParams({
      latitude: String(coordinates.latitude),
      longitude: String(coordinates.longitude),
      daily:
        "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,cloud_cover_mean",
      hourly:
        "temperature_2m,precipitation,precipitation_probability,wind_speed_10m,cloud_cover,weather_code",
      timezone: "auto",
      forecast_days: "16",
    });
    const data = await fetchProviderJson(
      `${getServerConfig().weatherApiBaseUrl}/v1/forecast?${params}`,
      "open-meteo-forecast",
    );
    return adaptWeatherResponse(data, requestedDates);
  },
};

export const weatherProvider = createWeatherService(openMeteoWeatherProvider, {
  maxConcurrency: 5,
  cacheTtlMs: 5 * 60 * 1000,
  l2Cache: getSharedCache(),
});

export function createPlacesProvider(client: HttpClient = httpClient): PlacesProvider {
  return {
    async findAttractions(city) {
      const config = getServerConfig();
      const key = config.openTripMapApiKey;
      if (key) {
        try {
          const params = new URLSearchParams({
            radius: "7000",
            lon: String(city.longitude),
            lat: String(city.latitude),
            rate: "2",
            limit: "12",
            format: "json",
            apikey: key,
          });
          const data = await fetchProviderJson(
            `${config.openTripMapApiBaseUrl}/0.1/ru/places/radius?${params}`,
            "opentripmap",
            {},
            9000,
            undefined,
            client,
          );
          return adaptOpenTripMapResponse(data);
        } catch (error) {
          if (error instanceof ProviderError && error.code === "REQUEST_CANCELLED") throw error;
          logServer("warn", "opentripmap_places_fallback", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
        }
      }

      const radiusMeters = 7000;
      const query = `[out:json][timeout:6];(
        nwr["name"]["tourism"~"attraction|museum|gallery|viewpoint|zoo|theme_park"](around:${radiusMeters},${city.latitude},${city.longitude});
        nwr["name"]["historic"](around:${radiusMeters},${city.latitude},${city.longitude});
        nwr["name"]["leisure"~"park|garden|nature_reserve"](around:${radiusMeters},${city.latitude},${city.longitude});
        nwr["name"]["natural"~"peak|waterfall|beach|wood"](around:${radiusMeters},${city.latitude},${city.longitude});
        nwr["name"]["amenity"~"theatre|arts_centre"](around:${radiusMeters},${city.latitude},${city.longitude});
      );out center tags 60;`;
      const data = await fetchOverpassJson(query, 7_000, client);
      return adaptOverpassPlacesResponse(
        data,
        { latitude: city.latitude, longitude: city.longitude },
      );
    }
  };
}

export const placesProvider: PlacesProvider = createPlacesProvider();
export const attractionsProvider = createAttractionsService(placesProvider, {
  maxConcurrency: 3,
  cacheTtlMs: 6 * 60 * 60 * 1000,
  fallbackCacheTtlMs: 60 * 1000,
  maxCacheEntries: 500,
  limit: 5,
  l2Cache: getSharedCache(),
});

export function createOsrmRoutingProvider(client: HttpClient = httpClient): RoutingProvider {
  return {
    async estimate(origin, candidate) {
      const coordinates = `${origin.longitude},${origin.latitude};${candidate.longitude},${candidate.latitude}`;
      const params = new URLSearchParams({
        overview: "simplified",
        geometries: "geojson",
        steps: "false",
        alternatives: "false",
      });
      const data = await fetchProviderJson(
        `${getServerConfig().routingApiBaseUrl}/route/v1/driving/${coordinates}?${params}`,
        "osrm",
        { cache: "no-store" },
        6000,
        { maxAttempts: 2 },
        client,
      );
      return adaptOsrmRouteResponse(data);
    },
  };
}

export const routingProvider: RoutingProvider = createRoutingService(createOsrmRoutingProvider(), {
  maxConcurrency: 3,
  cacheTtlMs: 24 * 60 * 60 * 1000,
  maxCacheEntries: 500,
  l2Cache: getSharedCache(),
});

// Compatibility functions for current callers. New application code should use
// the provider interfaces and concrete objects above.
export const geocodeLocation = (query: string) => geocodingProvider.search(query);
export const findCandidateCities = (origin: Coordinates, radiusKm: number) =>
  candidateProvider.find(origin, radiusKm);
export async function fetchWeather(coordinates: Coordinates, requestedDates: string[]): Promise<DailyForecast[]> {
  return (await weatherProvider.getForecast(coordinates, requestedDates)).days;
}
export const fetchAttractions = (candidate: DestinationCandidate, activity: import("./types").Activity) =>
  attractionsProvider.findAttractions(candidate, activity);
