import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { MemoryCache, type CachePort } from "./cache-port";
import { cacheKey, cacheKeys } from "./keys";
import { cacheMetricsSnapshot, resetCacheMetrics } from "./metrics";
import { readThrough } from "./read-through";

describe("cache keys", () => {
  it("are deterministic, normalized and versioned", () => {
    expect(cacheKeys.geocode("  МОСКВА ")).toBe(cacheKeys.geocode("москва"));
    expect(cacheKey("weather", "p", { b: 2, a: 1 }, "v1")).toBe(cacheKey("weather", "p", { a: 1, b: 2 }, "v1"));
    expect(cacheKey("weather", "p", { a: 1 }, "v1")).not.toBe(cacheKey("weather", "p", { a: 1 }, "v2"));
    expect(cacheKeys.geocode("secret-query")).not.toContain("secret-query");
    expect(cacheKeys.candidates(55.75001, 37.62001, 150.1)).toBe(
      cacheKeys.candidates(55.75002, 37.62002, 150.4),
    );
  });
});

describe("read-through L2", () => {
  it("serves a cross-instance hit and records saved calls", async () => {
    resetCacheMetrics();
    const cache = new MemoryCache();
    const load = vi.fn().mockResolvedValue({ value: 42 });
    const options = { cache, kind: "weather" as const, key: "k", ttlMs: 1000, schema: z.object({ value: z.number() }), load };
    await readThrough(options);
    await readThrough(options);
    expect(load).toHaveBeenCalledTimes(1);
    expect(cacheMetricsSnapshot().weather).toMatchObject({ hit: 1, providerCallSaved: 1 });
  });

  it("expires TTL and replaces invalid payloads", async () => {
    let now = 0;
    const cache = new MemoryCache(() => now);
    await cache.set("ttl", JSON.stringify({ value: 1 }), 10);
    now = 11;
    const load = vi.fn().mockResolvedValue({ value: 2 });
    await expect(readThrough({ cache, kind: "route", key: "ttl", ttlMs: 10, schema: z.object({ value: z.number() }), load })).resolves.toEqual({ value: 2 });
    await cache.set("invalid", "{broken", 100);
    await expect(readThrough({ cache, kind: "route", key: "invalid", ttlMs: 10, schema: z.object({ value: z.number() }), load })).resolves.toEqual({ value: 2 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent misses through a lease lock", async () => {
    const cache = new MemoryCache();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const load = vi.fn().mockImplementation(async () => { await gate; return { value: 7 }; });
    const options = { cache, kind: "candidates" as const, key: "shared", ttlMs: 1000, waitMs: 1000, schema: z.object({ value: z.number() }), load };
    const first = readThrough(options);
    const second = readThrough(options);
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    release();
    await expect(Promise.all([first, second])).resolves.toEqual([{ value: 7 }, { value: 7 }]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("degrades when cache operations fail and never caches loader errors", async () => {
    const releaseLock = vi.fn(async () => undefined);
    const unavailable: CachePort = {
      get: async () => { throw new Error("offline"); }, set: async () => { throw new Error("offline"); }, delete: async () => {},
      acquireLock: async () => { throw new Error("offline"); }, releaseLock,
    };
    const load = vi.fn().mockResolvedValue({ value: 1 });
    await expect(readThrough({ cache: unavailable, kind: "places", key: "x", ttlMs: 10, schema: z.object({ value: z.number() }), load })).resolves.toEqual({ value: 1 });
    expect(releaseLock).not.toHaveBeenCalled();
    const cache = new MemoryCache();
    const failing = vi.fn().mockRejectedValue(new Error("provider"));
    const options = { cache, kind: "weather" as const, key: "error", ttlMs: 1000, schema: z.object({ value: z.number() }), load: failing };
    await expect(readThrough(options)).rejects.toThrow("provider");
    await expect(readThrough(options)).rejects.toThrow("provider");
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it("returns the schema-normalized loader value", async () => {
    const schema = z.object({ value: z.string().trim() });
    await expect(readThrough({ cache: new MemoryCache(), kind: "weather", key: "normalized", ttlMs: 1000, schema, load: async () => ({ value: "  ready  " }) }))
      .resolves.toEqual({ value: "ready" });
  });

  it("serves a stale successful value when a provider refresh fails", async () => {
    let now = 0;
    const cache = new MemoryCache(() => now);
    const load = vi.fn()
      .mockResolvedValueOnce({ value: 1 })
      .mockRejectedValueOnce(new Error("provider offline"));
    const options = {
      cache,
      kind: "candidates" as const,
      key: "stale-candidates",
      ttlMs: 10,
      staleIfErrorTtlMs: 100,
      schema: z.object({ value: z.number() }),
      load,
    };

    await expect(readThrough(options)).resolves.toEqual({ value: 1 });
    now = 11;
    await expect(readThrough(options)).resolves.toEqual({ value: 1 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("can preserve cancellation instead of serving stale data", async () => {
    let now = 0;
    const cache = new MemoryCache(() => now);
    const cancelled = new Error("cancelled");
    const options = {
      cache,
      kind: "places" as const,
      key: "cancelled-stale",
      ttlMs: 10,
      staleIfErrorTtlMs: 100,
      shouldServeStale: (error: unknown) => error !== cancelled,
      schema: z.object({ value: z.number() }),
      load: vi.fn()
        .mockResolvedValueOnce({ value: 1 })
        .mockRejectedValueOnce(cancelled),
    };

    await readThrough(options);
    now = 11;
    await expect(readThrough(options)).rejects.toBe(cancelled);
  });
});
