import type { CacheKind } from "./keys";

export type CacheMetric = "hit" | "miss" | "stale" | "invalid" | "lockAcquired" | "lockContended" | "redisError" | "fallback" | "providerCallSaved";
type Counters = Record<CacheMetric, number>;
const names: CacheMetric[] = ["hit", "miss", "stale", "invalid", "lockAcquired", "lockContended", "redisError", "fallback", "providerCallSaved"];
const counters = new Map<CacheKind, Counters>();

export function recordCacheMetric(kind: CacheKind, metric: CacheMetric): void {
  const current = counters.get(kind) ?? Object.fromEntries(names.map((name) => [name, 0])) as Counters;
  current[metric] += 1;
  counters.set(kind, current);
}

export function cacheMetricsSnapshot(): Partial<Record<CacheKind, Counters>> {
  return Object.fromEntries([...counters].map(([kind, value]) => [kind, { ...value }]));
}

export function resetCacheMetrics(): void { counters.clear(); }
