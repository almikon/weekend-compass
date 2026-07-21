import { describe, expect, it, vi } from "vitest";
import { InMemoryAnalyticsSink, safeTrack, type AnalyticsSink } from "./analytics";

const event = {
  eventId: "00000000-0000-4000-8000-000000000003",
  schemaVersion: 2 as const,
  eventName: "route_opened" as const,
  occurredAt: new Date().toISOString(),
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  searchId: "00000000-0000-4000-8000-000000000002",
  destinationId: "city-1",
};

describe("analytics sink", () => {
  it("keeps a bounded event buffer", () => {
    const sink = new InMemoryAnalyticsSink(1);
    sink.track(event);
    sink.track({ ...event, eventId: "00000000-0000-4000-8000-000000000004", destinationId: "city-2" });
    expect(sink.snapshot()).toHaveLength(1);
    expect(sink.snapshot()[0]).toMatchObject({ destinationId: "city-2" });
  });

  it("never propagates a sink failure", async () => {
    const sink: AnalyticsSink = { track: vi.fn().mockRejectedValue(new Error("offline")) };
    expect(() => safeTrack(event, sink)).not.toThrow();
    await Promise.resolve();
  });
});
