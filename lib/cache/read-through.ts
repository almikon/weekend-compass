import { randomUUID } from "node:crypto";
import type { ZodType } from "zod";
import type { CachePort } from "./cache-port";
import type { CacheKind } from "./keys";
import { recordCacheMetric } from "./metrics";

export interface ReadThroughOptions<T> {
  cache: CachePort;
  kind: CacheKind;
  key: string;
  ttlMs: number | ((value: T) => number);
  schema: ZodType<T>;
  load: () => Promise<T>;
  lockTtlMs?: number;
  waitMs?: number;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function read<T>(options: ReadThroughOptions<T>): Promise<T | undefined> {
  let raw: string | null;
  try { raw = await options.cache.get(options.key); }
  catch { recordCacheMetric(options.kind, "redisError"); recordCacheMetric(options.kind, "fallback"); return undefined; }
  if (raw === null) { recordCacheMetric(options.kind, "miss"); return undefined; }
  try {
    const parsed = options.schema.safeParse(JSON.parse(raw));
    if (parsed.success) { recordCacheMetric(options.kind, "hit"); recordCacheMetric(options.kind, "providerCallSaved"); return parsed.data; }
  } catch {}
  recordCacheMetric(options.kind, "invalid");
  try { await options.cache.delete(options.key); } catch { recordCacheMetric(options.kind, "redisError"); }
  return undefined;
}

export async function readThrough<T>(options: ReadThroughOptions<T>): Promise<T> {
  const cached = await read(options);
  if (cached !== undefined) return cached;
  const token = randomUUID();
  const lockKey = `${options.key}:lock`;
  let acquired = false;
  let lockUnavailable = false;
  try { acquired = await options.cache.acquireLock(lockKey, token, options.lockTtlMs ?? 15_000); }
  catch { lockUnavailable = true; recordCacheMetric(options.kind, "redisError"); recordCacheMetric(options.kind, "fallback"); }
  if (acquired) recordCacheMetric(options.kind, "lockAcquired");
  else if (!lockUnavailable) {
    recordCacheMetric(options.kind, "lockContended");
    const deadline = Date.now() + (options.waitMs ?? 2_000);
    while (Date.now() < deadline) {
      await pause(50);
      const value = await read(options);
      if (value !== undefined) return value;
    }
  }
  try {
    const value = await options.load();
    const validated = options.schema.parse(value);
    const ttlMs = typeof options.ttlMs === "function" ? options.ttlMs(validated) : options.ttlMs;
    try { await options.cache.set(options.key, JSON.stringify(validated), ttlMs); }
    catch { recordCacheMetric(options.kind, "redisError"); recordCacheMetric(options.kind, "fallback"); }
    return validated;
  } finally {
    if (acquired) {
      try { await options.cache.releaseLock(lockKey, token); } catch { recordCacheMetric(options.kind, "redisError"); }
    }
  }
}
