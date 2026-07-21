import { afterEach, describe, expect, it, vi } from "vitest";
import { rejectCrossOriginMutation } from "./auth-guard";

describe("profile mutation CSRF boundary", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("requires JSON and rejects an untrusted browser origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "https://weekend.example");
    expect(rejectCrossOriginMutation(new Request("https://weekend.example/api/profile", { method: "PUT", body: "x" }))?.status).toBe(415);
    expect(rejectCrossOriginMutation(new Request("https://weekend.example/api/profile", { method: "PUT", headers: { "Content-Type": "application/json", Origin: "https://evil.example" }, body: "{}" }))?.status).toBe(403);
  });

  it("accepts the exact configured origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("BETTER_AUTH_URL", "https://weekend.example");
    expect(rejectCrossOriginMutation(new Request("https://weekend.example/api/profile", { method: "PUT", headers: { "Content-Type": "application/json", Origin: "https://weekend.example" }, body: "{}" }))).toBeNull();
  });
});
