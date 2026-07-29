import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";
import { rejectCrossOriginMutation } from "../auth-guard";

describe("HTTP security policy", () => {
  it("sets CSP, framing, MIME and privacy headers", async () => {
    const rules = await nextConfig.headers!();
    const headers = new Map(rules[0].headers.map((item) => [item.key, item.value]));
    expect(headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBeTruthy();
    expect(headers.get("Permissions-Policy")).toContain("geolocation=(self)");
    expect(headers.get("Content-Security-Policy")).not.toContain("upgrade-insecure-requests");
    expect(headers.has("Strict-Transport-Security")).toBe(false);
  });

  it("rejects cross-origin cookie mutations and never grants wildcard CORS", () => {
    const response = rejectCrossOriginMutation(new Request("http://localhost/api/profile", {
      method: "PUT",
      headers: { origin: "https://evil.example", "content-type": "application/json" },
      body: "{}",
    }));
    expect(response?.status).toBe(403);
    expect(response?.headers.get("access-control-allow-origin")).toBeNull();
  });
});
