import { describe, expect, it, vi } from "vitest";
import { POST } from "./route";

vi.mock("@/lib/security/rate-limit", () => ({ enforceRateLimit: vi.fn(async () => null) }));

describe("account funnel analytics", () => {
  it("silently ignores events without explicit consent", async () => {
    const response = await POST(new Request("http://localhost/api/analytics/account", { method: "POST", body: JSON.stringify({ event: "signup_started" }) }));
    expect(response.status).toBe(204);
  });

  it("accepts only the bounded event vocabulary", async () => {
    const headers = { "content-type": "application/json", "x-analytics-consent": "granted" };
    expect((await POST(new Request("http://localhost/api/analytics/account", { method: "POST", headers, body: JSON.stringify({ event: "signup_completed" }) }))).status).toBe(202);
    expect((await POST(new Request("http://localhost/api/analytics/account", { method: "POST", headers, body: JSON.stringify({ event: "user@example.test" }) }))).status).toBe(400);
  });
});
