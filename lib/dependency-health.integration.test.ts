import { describe, expect, it, vi } from "vitest";
import { closeSharedCache } from "./cache/redis-cache";
import { checkReadiness } from "./dependency-health";
import { closeDatabase } from "./storage/client";

const databaseUrl = process.env.DATABASE_TEST_URL;
const redisUrl = process.env.REDIS_TEST_URL;
const integration = describe.skipIf(!databaseUrl || !redisUrl || !process.env.DATABASE_URL || !process.env.REDIS_URL);

integration("dependency readiness wiring", () => {
  it("probes live PostgreSQL and Redis dependencies", async () => {
    try {
      vi.stubEnv("DATABASE_URL", databaseUrl);
      vi.stubEnv("REDIS_URL", redisUrl);
      vi.stubEnv("BETTER_AUTH_SECRET", undefined);
      await expect(checkReadiness({ production: true }))
        .resolves.toMatchObject({ ready: false, database: "ready", redis: "ready", auth: "required" });

      vi.stubEnv("BETTER_AUTH_SECRET", "test-only-readiness-secret-32-bytes");
      await expect(checkReadiness({ production: true }))
        .resolves.toMatchObject({ ready: true, database: "ready", redis: "ready", auth: "ready" });
    } finally {
      vi.unstubAllEnvs();
      await closeSharedCache();
      await closeDatabase();
    }
  });
});
