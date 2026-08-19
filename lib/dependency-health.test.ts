import { describe, expect, it, vi } from "vitest";
import { checkReadiness } from "./dependency-health";

describe("dependency readiness", () => {
  it("keeps unconfigured dependencies optional outside production", async () => {
    await expect(checkReadiness({ production: false, databaseConfigured: false, redisConfigured: false }))
      .resolves.toMatchObject({ ready: true, database: "optional", redis: "optional", auth: "optional", email: { configured: false, status: "disabled" }, google: { configured: false, callback: "not-configured" } });
  });

  it("requires both dependencies in production", async () => {
    await expect(checkReadiness({ production: true, databaseConfigured: false, redisConfigured: false }))
      .resolves.toMatchObject({ ready: false, database: "required", redis: "required", auth: "required" });
  });

  it("reports a configured but unreachable dependency without exposing its error", async () => {
    const checkDatabase = vi.fn().mockResolvedValue(undefined);
    const checkRedis = vi.fn().mockRejectedValue(new Error("redis://user:secret@internal"));
    await expect(checkReadiness({ production: true, databaseConfigured: true, redisConfigured: true, checkDatabase, checkRedis }))
      .resolves.toMatchObject({ ready: false, database: "ready", redis: "unavailable" });
  });
});
