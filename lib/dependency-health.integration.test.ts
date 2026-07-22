import { describe, expect, it } from "vitest";
import { closeSharedCache } from "./cache/redis-cache";
import { checkReadiness } from "./dependency-health";
import { closeDatabase } from "./storage/client";

const databaseUrl = process.env.DATABASE_TEST_URL;
const redisUrl = process.env.REDIS_TEST_URL;
const integration = describe.skipIf(!databaseUrl || !redisUrl || !process.env.DATABASE_URL || !process.env.REDIS_URL);

integration("dependency readiness wiring", () => {
  it("probes live PostgreSQL and Redis dependencies", async () => {
    try {
      await expect(checkReadiness({ production: true }))
        .resolves.toEqual({ ready: true, database: "ready", redis: "ready" });
    } finally {
      await closeSharedCache();
      await closeDatabase();
    }
  });
});
