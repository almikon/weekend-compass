import { afterAll, describe, expect, it } from "vitest";
import { createClient } from "redis";
import { RedisRateLimitStore } from "./rate-limit";

const url = process.env.REDIS_TEST_URL;
describe.skipIf(!url)("Redis rate limiter integration", () => {
  const prefix = `weekend-compass:test:rate-limit:${crypto.randomUUID()}`;
  const store = new RedisRateLimitStore(url!);

  afterAll(async () => {
    const cleanup = createClient({ url });
    await cleanup.connect();
    for await (const key of cleanup.scanIterator({ MATCH: `${prefix}*` })) await cleanup.del(key);
    await cleanup.quit();
    await store.close();
  });

  it("atomically counts concurrent requests and preserves the TTL", async () => {
    const results = await Promise.all(Array.from({ length: 50 }, () => store.consume(`${prefix}:window`, 2_000)));
    expect(results.map((item) => item.count).sort((a, b) => a - b)).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
    expect(results.every((item) => item.resetAt > Date.now())).toBe(true);
  });
});
