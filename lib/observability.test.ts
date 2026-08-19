import { describe, expect, it } from "vitest";
import { scrubTelemetryAttributes } from "./observability";

describe("telemetry privacy and cardinality boundary", () => {
  it("drops secrets, personal data, coordinates, URLs and payloads", () => {
    expect(scrubTelemetryAttributes({ provider: "osrm", durationMs: 12, latitude: 55.7, longitude: 37.6, email: "person@example.com", accountId: "subject", sessionId: "session", ipAddress: "203.0.113.1", cookie: "sid=x", providerUrl: "https://example.test/?key=x", payload: "raw", recoveryCode: "never", totpSecret: "never" }))
      .toEqual({ provider: "osrm", durationMs: 12 });
  });
});
