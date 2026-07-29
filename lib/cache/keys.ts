import { createHash } from "node:crypto";

export const CACHE_SCHEMA_VERSION = "v1";
export type CacheKind = "geocode" | "candidates" | "weather" | "places" | "route";

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${stable(item)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function cacheKey(kind: CacheKind, provider: string, input: unknown, version = CACHE_SCHEMA_VERSION): string {
  const digest = createHash("sha256").update(stable(input)).digest("hex").slice(0, 32);
  return `weekend-compass:${version}:${kind}:${provider}:${digest}`;
}

export const cacheKeys = {
  geocode: (query: string) => cacheKey("geocode", "open-meteo", { query: query.normalize("NFKC").trim().toLocaleLowerCase("ru-RU") }),
  candidates: (latitude: number, longitude: number, radiusKm: number) => cacheKey("candidates", "overpass-v2", {
    latitude: Number(latitude.toFixed(3)),
    longitude: Number(longitude.toFixed(3)),
    radiusKm: Math.round(radiusKm),
  }),
  weather: (latitude: number, longitude: number, dates: string[]) => cacheKey("weather", "open-meteo", { latitude: Number(latitude.toFixed(4)), longitude: Number(longitude.toFixed(4)), dates: [...dates].sort() }),
  places: (latitude: number, longitude: number, activity: string) => cacheKey("places", "places-v3", { latitude: Number(latitude.toFixed(5)), longitude: Number(longitude.toFixed(5)), activity }),
  route: (aLat: number, aLon: number, bLat: number, bLon: number) => cacheKey("route", "osrm-driving-v1", { aLat: Number(aLat.toFixed(5)), aLon: Number(aLon.toFixed(5)), bLat: Number(bLat.toFixed(5)), bLon: Number(bLon.toFixed(5)) }),
};
