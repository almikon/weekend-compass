import { createClient } from "redis";
import type { CachePort } from "./cache-port";
import { NoopCache } from "./cache-port";
import { logServer } from "../logger";

export class RedisCache implements CachePort {
  private client?: ReturnType<typeof createClient>;
  private connecting?: Promise<ReturnType<typeof createClient>>;
  private disabledUntil = 0;
  constructor(private readonly url: string, private readonly connectTimeoutMs = 500) {}

  private trip(error: unknown): never {
    const shouldLog = Date.now() >= this.disabledUntil;
    this.disabledUntil = Date.now() + 30_000;
    if (shouldLog) logServer("warn", "redis_cache_unavailable", { retryAfterMs: 30_000, errorName: error instanceof Error ? error.name : "UnknownError" });
    throw error;
  }

  private async connection(): Promise<ReturnType<typeof createClient>> {
    if (Date.now() < this.disabledUntil) throw new Error("Redis circuit is open");
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createClient({ url: this.url, socket: { connectTimeout: this.connectTimeoutMs, reconnectStrategy: false } });
      client.on("error", () => undefined);
      this.connecting = client.connect()
        .then(() => (this.client = client))
        .catch((error) => {
          return this.trip(error);
        })
        .finally(() => { this.connecting = undefined; });
    }
    return this.connecting!;
  }
  private async execute<T>(operation: (client: ReturnType<typeof createClient>) => Promise<T>): Promise<T> {
    try { return await operation(await this.connection()); } catch (error) { return this.trip(error); }
  }
  async get(key: string) { return this.execute((client) => client.get(key)); }
  async set(key: string, value: string, ttlMs: number) { await this.execute((client) => client.set(key, value, { PX: ttlMs })); }
  async delete(key: string) { await this.execute((client) => client.del(key)); }
  async acquireLock(key: string, token: string, ttlMs: number) { return (await this.execute((client) => client.set(key, token, { NX: true, PX: ttlMs }))) === "OK"; }
  async releaseLock(key: string, token: string) {
    await this.execute((client) => client.eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", { keys: [key], arguments: [token] }));
  }
}

let shared: CachePort | undefined;
export function getSharedCache(): CachePort {
  if (shared) return shared;
  const url = process.env.REDIS_URL?.trim();
  if (!url) {
    logServer("info", "redis_cache_disabled", { mode: "noop" });
    return (shared = new NoopCache());
  }
  return (shared = new RedisCache(url, Number(process.env.REDIS_CONNECT_TIMEOUT_MS) || 500));
}
