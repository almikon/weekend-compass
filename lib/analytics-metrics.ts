import type { AnalyticsEvent } from "./analytics-events";

export interface AnalyticsMetrics {
  searchesStarted: number;
  searchesCompleted: number;
  emptyRate: number;
  errorRate: number;
  routeOpenConversion: number;
  fallbackRate: number;
  p50SearchDurationMs: number | null;
}

function ratio(numerator: number, denominator: number): number {
  return denominator ? Number((numerator / denominator).toFixed(4)) : 0;
}

export function calculateAnalyticsMetrics(events: readonly AnalyticsEvent[]): AnalyticsMetrics {
  const started = new Set(events.filter((event) => event.eventName === "search_started").map((event) => event.searchId));
  const completedEvents = events.filter((event) => event.eventName === "search_completed");
  const completed = new Set(completedEvents.map((event) => event.searchId));
  const empty = new Set(events.filter((event) => event.eventName === "search_empty").map((event) => event.searchId));
  const failed = new Set(events.filter((event) => event.eventName === "search_failed").map((event) => event.searchId));
  const routeOpened = new Set(events.filter((event) => event.eventName === "route_opened").map((event) => event.searchId));
  const fallbackSearches = new Set(completedEvents.filter((event) => event.fallbackCount > 0).map((event) => event.searchId));
  const durations = completedEvents.map((event) => event.durationMs).sort((a, b) => a - b);

  return {
    searchesStarted: started.size,
    searchesCompleted: completed.size,
    emptyRate: ratio(empty.size, started.size),
    errorRate: ratio(failed.size, started.size),
    routeOpenConversion: ratio([...completed].filter((searchId) => routeOpened.has(searchId)).length, completed.size),
    fallbackRate: ratio(fallbackSearches.size, completed.size),
    p50SearchDurationMs: durations.length ? durations[Math.floor((durations.length - 1) / 2)] : null,
  };
}
