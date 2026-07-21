import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "redis";
import { RedisCache } from "./redis-cache";

const url = process.env.REDIS_TEST_URL;
describe.skipIf(!url)("RedisCache integration", () => {
  const prefix = `weekend-compass:test:${crypto.randomUUID()}`;
  const cache = new RedisCache(url!);
  const client = createClient({ url });
  beforeAll(async () => { await client.connect(); });
  afterAll(async () => { for await (const key of client.scanIterator({ MATCH: `${prefix}*` })) await client.del(key); await client.quit(); });

  it("supports TTL and token-safe distributed locks", async () => {
    await cache.set(`${prefix}:value`, "ok", 1000);
    expect(await cache.get(`${prefix}:value`)).toBe("ok");
    expect(await cache.acquireLock(`${prefix}:lock`, "owner", 1000)).toBe(true);
    expect(await cache.acquireLock(`${prefix}:lock`, "other", 1000)).toBe(false);
    await cache.releaseLock(`${prefix}:lock`, "other");
    expect(await cache.acquireLock(`${prefix}:lock`, "other", 1000)).toBe(false);
    await cache.releaseLock(`${prefix}:lock`, "owner");
    expect(await cache.acquireLock(`${prefix}:lock`, "other", 1000)).toBe(true);
  });
});
