import type { GeocodingResult } from "./types";

export type LocationSearchStatus = "idle" | "loading" | "success" | "error";

export interface LocationSearchState {
  status: LocationSearchStatus;
  results: GeocodingResult[];
  message?: string;
}

type SearchListener = (state: LocationSearchState) => void;
type LocationFetcher = (query: string, signal: AbortSignal) => Promise<GeocodingResult[]>;

interface LocationSearchOptions {
  debounceMs?: number;
  minimumQueryLength?: number;
  fetchLocations?: LocationFetcher;
}

function isGeocodingResult(value: unknown): value is GeocodingResult {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.country === "string" &&
    typeof item.admin1 === "string" &&
    typeof item.latitude === "number" &&
    Number.isFinite(item.latitude) &&
    typeof item.longitude === "number" &&
    Number.isFinite(item.longitude)
  );
}

async function fetchLocations(query: string, signal: AbortSignal): Promise<GeocodingResult[]> {
  const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`, { signal });
  if (!response.ok) throw new Error("Не удалось выполнить поиск города");

  const body: unknown = await response.json();
  if (!body || typeof body !== "object" || !("results" in body)) {
    throw new Error("Сервис поиска города вернул некорректный ответ");
  }
  const results = (body as { results?: unknown }).results;
  if (!Array.isArray(results) || !results.every(isGeocodingResult)) {
    throw new Error("Сервис поиска города вернул некорректный ответ");
  }
  return results;
}

export interface LocationSearchController {
  search(query: string, listener: SearchListener): void;
  cancel(): void;
}

export function createLocationSearch(options: LocationSearchOptions = {}): LocationSearchController {
  const debounceMs = options.debounceMs ?? 300;
  const minimumQueryLength = options.minimumQueryLength ?? 2;
  const load = options.fetchLocations ?? fetchLocations;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let request: AbortController | undefined;
  let generation = 0;

  function cancel() {
    generation += 1;
    if (timer) clearTimeout(timer);
    timer = undefined;
    request?.abort();
    request = undefined;
  }

  function search(query: string, listener: SearchListener) {
    cancel();
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < minimumQueryLength) {
      listener({ status: "idle", results: [] });
      return;
    }

    const currentGeneration = generation;
    listener({ status: "loading", results: [] });
    timer = setTimeout(async () => {
      timer = undefined;
      const controller = new AbortController();
      request = controller;
      try {
        const results = await load(normalizedQuery, controller.signal);
        if (generation !== currentGeneration || controller.signal.aborted) return;
        request = undefined;
        listener({ status: "success", results });
      } catch (error) {
        if (generation !== currentGeneration || controller.signal.aborted) return;
        request = undefined;
        listener({
          status: "error",
          results: [],
          message: error instanceof Error ? error.message : "Не удалось выполнить поиск города",
        });
      }
    }, debounceMs);
  }

  return { search, cancel };
}
