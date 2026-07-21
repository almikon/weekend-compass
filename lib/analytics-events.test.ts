import { describe, expect, it } from "vitest";
import { analyticsEventSchema, clientAnalyticsEventSchema } from "./analytics-events";

const common = {
  eventId: "00000000-0000-4000-8000-000000000003",
  schemaVersion: 2,
  occurredAt: "2026-07-20T10:00:00.000Z",
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  searchId: "00000000-0000-4000-8000-000000000002",
};

describe("analytics event schemas", () => {
  it("accepts a minimal route event", () => {
    expect(clientAnalyticsEventSchema.parse({ ...common, eventName: "route_opened", destinationId: "city-1" })).toBeTruthy();
  });

  it("rejects arbitrary names, nested data and sensitive extra fields", () => {
    expect(analyticsEventSchema.safeParse({ ...common, eventName: "arbitrary", data: {} }).success).toBe(false);
    expect(clientAnalyticsEventSchema.safeParse({ ...common, eventName: "route_opened", destinationId: "city-1", coordinates: { latitude: 1, longitude: 2 } }).success).toBe(false);
  });
});
