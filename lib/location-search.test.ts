import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocationSearch, type LocationSearchState } from "./location-search";
import type { GeocodingResult } from "./types";

const london: GeocodingResult = {
  id: "1",
  name: "Лондон",
  country: "Великобритания",
  admin1: "Англия",
  latitude: 51.5074,
  longitude: -0.1278,
};

afterEach(() => vi.useRealTimers());

describe("location search", () => {
  it("debounces rapid input and requests only the latest query", async () => {
    vi.useFakeTimers();
    const fetchLocations = vi.fn(async () => [london]);
    const states: LocationSearchState[] = [];
    const search = createLocationSearch({ debounceMs: 300, fetchLocations });

    search.search("ло", (state) => states.push(state));
    await vi.advanceTimersByTimeAsync(200);
    search.search("лондон", (state) => states.push(state));
    await vi.advanceTimersByTimeAsync(299);
    expect(fetchLocations).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(fetchLocations).toHaveBeenCalledTimes(1);
    expect(fetchLocations).toHaveBeenCalledWith("лондон", expect.any(AbortSignal));
    expect(states.at(-1)).toEqual({ status: "success", results: [london] });
  });

  it("aborts the previous request and ignores its late response", async () => {
    vi.useFakeTimers();
    const resolvers: Array<(results: GeocodingResult[]) => void> = [];
    const signals: AbortSignal[] = [];
    const fetchLocations = vi.fn((_query: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise<GeocodingResult[]>((resolve) => resolvers.push(resolve));
    });
    const states: LocationSearchState[] = [];
    const search = createLocationSearch({ debounceMs: 10, fetchLocations });

    search.search("лон", (state) => states.push(state));
    await vi.advanceTimersByTimeAsync(10);
    search.search("лондон", (state) => states.push(state));
    expect(signals[0].aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10);

    resolvers[1]([london]);
    await Promise.resolve();
    resolvers[0]([{ ...london, id: "stale", name: "Устаревший результат" }]);
    await Promise.resolve();

    expect(states.at(-1)).toEqual({ status: "success", results: [london] });
    expect(states).not.toContainEqual(expect.objectContaining({ results: [expect.objectContaining({ id: "stale" })] }));
  });

  it("clears results and cancels work for a short query", async () => {
    vi.useFakeTimers();
    const fetchLocations = vi.fn(async () => [london]);
    const states: LocationSearchState[] = [];
    const search = createLocationSearch({ fetchLocations });

    search.search("лондон", (state) => states.push(state));
    search.search("л", (state) => states.push(state));
    await vi.runAllTimersAsync();

    expect(fetchLocations).not.toHaveBeenCalled();
    expect(states.at(-1)).toEqual({ status: "idle", results: [] });
  });

  it("reports a current request error without retaining suggestions", async () => {
    vi.useFakeTimers();
    const search = createLocationSearch({
      debounceMs: 10,
      fetchLocations: async () => {
        throw new Error("Сервис временно недоступен");
      },
    });
    const states: LocationSearchState[] = [];

    search.search("лондон", (state) => states.push(state));
    await vi.runAllTimersAsync();

    expect(states.at(-1)).toEqual({
      status: "error",
      results: [],
      message: "Сервис временно недоступен",
    });
  });
});
