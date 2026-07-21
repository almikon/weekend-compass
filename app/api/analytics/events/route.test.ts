import { describe, expect, it } from "vitest";
import { POST } from "./route";

const valid = {
  eventId: "00000000-0000-4000-8000-000000000003",
  schemaVersion: 2,
  eventName: "route_opened",
  occurredAt: "2026-07-20T10:00:00.000Z",
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  searchId: "00000000-0000-4000-8000-000000000002",
  destinationId: "city-1",
};

describe("analytics event endpoint", () => {
  it("accepts allowlisted flat events", async () => {
    const response = await POST(new Request("http://localhost/api/analytics/events", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(valid),
    }));
    expect(response.status).toBe(202);
  });

  it("rejects extra sensitive fields and oversized bodies", async () => {
    const invalid = await POST(new Request("http://localhost/api/analytics/events", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...valid, coordinates: { latitude: 1, longitude: 2 } }),
    }));
    expect(invalid.status).toBe(400);
    const oversized = await POST(new Request("http://localhost/api/analytics/events", {
      method: "POST", headers: { "content-length": "9000" }, body: "{}",
    }));
    expect(oversized.status).toBe(413);
  });
});
