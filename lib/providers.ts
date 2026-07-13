import { fallbackAttractions, fallbackCandidates } from "./fallback";
import { haversineKm } from "./geo";
import { describeWeather } from "./weather";
import type { Attraction, Coordinates, DailyWeather } from "./types";

const USER_AGENT = "WeekendCompass/0.1 contact@example.com";

async function fetchJson<T>(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { "User-Agent": USER_AGENT, ...(init.headers ?? {}) },
      next: { revalidate: 1800 },
    });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

export async function geocodeLocation(query: string) {
  const params = new URLSearchParams({ name: query, count: "8", language: "ru", format: "json" });
  const data = await fetchJson<{ results?: Array<Record<string, unknown>> }>(
    `https://geocoding-api.open-meteo.com/v1/search?${params}`,
  );
  return (data.results ?? []).map((item) => ({
    id: String(item.id ?? `${item.latitude}-${item.longitude}`),
    name: String(item.name ?? "Неизвестное место"),
    country: String(item.country ?? ""),
    admin1: String(item.admin1 ?? ""),
    latitude: Number(item.latitude),
    longitude: Number(item.longitude),
  }));
}

type Candidate = {
  id: string;
  name: string;
  country?: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  source: "live" | "fallback";
};

export async function findCandidateCities(origin: Coordinates, radiusKm: number): Promise<Candidate[]> {
  const radiusMeters = Math.round(radiusKm * 1000);
  const query = `[out:json][timeout:18];(
    node["place"~"city|town"](around:${radiusMeters},${origin.latitude},${origin.longitude});
  );out tags center 100;`;
  try {
    const data = await fetchJson<{ elements: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> }>(
      "https://overpass-api.de/api/interpreter",
      { method: "POST", body: new URLSearchParams({ data: query }) },
      20000,
    );
    return data.elements
      .filter((item) => item.tags?.name)
      .map((item) => ({
        id: String(item.id),
        name: item.tags?.["name:ru"] ?? item.tags?.name ?? "Без названия",
        country: item.tags?.["addr:country"],
        latitude: item.lat,
        longitude: item.lon,
        distanceKm: haversineKm(origin, { latitude: item.lat, longitude: item.lon }),
        source: "live" as const,
        population: Number(item.tags?.population ?? 0),
      }))
      .filter((item) => item.distanceKm >= Math.min(15, radiusKm * 0.12) && item.distanceKm <= radiusKm)
      .sort((a, b) => (b.population || 0) - (a.population || 0) || a.distanceKm - b.distanceKm)
      .slice(0, 36)
      .map(({ population: _population, ...item }) => item);
  } catch {
    return fallbackCandidates(origin, radiusKm).map((item) => ({
      id: `${item.latitude}-${item.longitude}`,
      name: item.name,
      country: item.country,
      latitude: item.latitude,
      longitude: item.longitude,
      distanceKm: item.distanceKm,
      source: "fallback" as const,
    }));
  }
}

export async function fetchWeather(
  coordinates: Coordinates,
  requestedDates: string[],
): Promise<DailyWeather[]> {
  const params = new URLSearchParams({
    latitude: String(coordinates.latitude),
    longitude: String(coordinates.longitude),
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
    timezone: "auto",
    forecast_days: "16",
  });
  const data = await fetchJson<{
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_sum: number[];
      precipitation_probability_max: number[];
      wind_speed_10m_max: number[];
    };
  }>(`https://api.open-meteo.com/v1/forecast?${params}`);

  const wanted = new Set(requestedDates);
  return data.daily.time
    .map((date, index) => ({
      date,
      minTemperature: Math.round(data.daily.temperature_2m_min[index]),
      maxTemperature: Math.round(data.daily.temperature_2m_max[index]),
      rainProbability: Math.round(data.daily.precipitation_probability_max[index] ?? 0),
      precipitation: Number((data.daily.precipitation_sum[index] ?? 0).toFixed(1)),
      windSpeed: Math.round(data.daily.wind_speed_10m_max[index] ?? 0),
      weatherCode: data.daily.weather_code[index],
      description: describeWeather(data.daily.weather_code[index]),
    }))
    .filter((day) => wanted.has(day.date));
}

export async function fetchAttractions(city: Candidate): Promise<Attraction[]> {
  const key = process.env.OPENTRIPMAP_API_KEY;
  if (key) {
    try {
      const params = new URLSearchParams({
        radius: "7000",
        lon: String(city.longitude),
        lat: String(city.latitude),
        rate: "2",
        limit: "6",
        format: "json",
        apikey: key,
      });
      const data = await fetchJson<Array<{ name?: string; kinds?: string; dist?: number }>>(
        `https://api.opentripmap.com/0.1/ru/places/radius?${params}`,
      );
      const attractions = data
        .filter((item) => item.name)
        .map((item) => ({
          name: item.name as string,
          kind: item.kinds?.split(",")[0] ?? "attraction",
          distanceKm: item.dist ? Math.round((item.dist / 1000) * 10) / 10 : undefined,
        }))
        .slice(0, 5);
      if (attractions.length) return attractions;
    } catch {
      // Continue with lightweight fallback.
    }
  }
  return fallbackAttractions(city.name);
}
