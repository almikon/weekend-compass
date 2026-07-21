import { describe, expect, it } from "vitest";
import { calculateAnalyticsMetrics } from "./analytics-metrics";
import type { AnalyticsEvent } from "./analytics-events";

const common = { eventId: "00000000-0000-4000-8000-000000000003", schemaVersion: 2 as const, occurredAt: "2026-07-20T10:00:00.000Z", anonymousSessionId: "00000000-0000-4000-8000-000000000001" };
const outcome = { durationMs: 120, candidatesFound: 3, candidatesDisplayed: 2, providerSuccessCount: 4, providerFailureCount: 1, fallbackCount: 1, fallbackKind: "routing" as const, routingAvailable: false, placesAvailable: true, weatherAvailable: true };

describe("calculateAnalyticsMetrics", () => {
  it("calculates the primary route conversion per completed search", () => {
    const one = "00000000-0000-4000-8000-000000000002";
    const two = "00000000-0000-4000-8000-000000000003";
    const events: AnalyticsEvent[] = [
      { ...common, searchId: one, eventName: "search_started", radiusBand: "100-249", tripLengthBand: "2" },
      { ...common, searchId: two, eventName: "search_started", radiusBand: "100-249", tripLengthBand: "2" },
      { ...common, ...outcome, searchId: one, eventName: "search_completed" },
      { ...common, ...outcome, fallbackCount: 0, fallbackKind: undefined, searchId: two, eventName: "search_completed" },
      { ...common, searchId: one, eventName: "route_opened", destinationId: "city-1" },
    ];
    expect(calculateAnalyticsMetrics(events)).toMatchObject({
      searchesStarted: 2,
      searchesCompleted: 2,
      routeOpenConversion: 0.5,
      fallbackRate: 0.5,
      p50SearchDurationMs: 120,
    });
  });
});
