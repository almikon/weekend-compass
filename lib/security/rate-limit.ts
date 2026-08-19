import { createHmac } from "node:crypto";
import { createClient } from "redis";
import { NextResponse } from "next/server";
import { logServer } from "../logger";
import { getOrCreateRequestId } from "../request-context";
import { CooldownCircuit } from "../circuit-breaker";

export type RateLimitPolicyName = "search" | "geocode" | "analytics" | "auth" | "authSignIn" | "authSignUp" | "authVerifyResend" | "authPasswordResetRequest" | "authPasswordResetComplete" | "account" | "read";

export interface RateLimitPolicy {
  limit: number;
  fallbackLimit: number;
  windowMs: number;
}

export const RATE_LIMIT_POLICIES: Record<RateLimitPolicyName, RateLimitPolicy> = {
  search: { limit: 10, fallbackLimit: 5, windowMs: 60_000 },
  geocode: { limit: 60, fallbackLimit: 30, windowMs: 60_000 },
  analytics: { limit: 120, fallbackLimit: 60, windowMs: 60_000 },
  auth: { limit: 20, fallbackLimit: 10, windowMs: 60_000 },
  authSignIn: { limit: 10, fallbackLimit: 5, windowMs: 60_000 },
  authSignUp: { limit: 5, fallbackLimit: 3, windowMs: 60 * 60_000 },
  authVerifyResend: { limit: 3, fallbackLimit: 2, windowMs: 60_000 },
  authPasswordResetRequest: { limit: 5, fallbackLimit: 3, windowMs: 60 * 60_000 },
  authPasswordResetComplete: { limit: 5, fallbackLimit: 3, windowMs: 60 * 60_000 },
  account: { limit: 5, fallbackLimit: 3, windowMs: 60 * 60_000 },
  read: { limit: 120, fallbackLimit: 60, windowMs: 60_000 },
};

interface ConsumeResult { count: number; resetAt: number }
export interface RateLimitStore {
  consume(key: string, windowMs: number, now: number): Promise<ConsumeResult>;
}

class RedisRateLimitCircuitOpenError extends Error {}

export class MemoryRateLimitStore implements RateLimitStore {
  private readonly windows = new Map<string, ConsumeResult>();
  constructor(private readonly maxEntries = 10_000) {}
  async consume(key: string, windowMs: number, now: number): Promise<ConsumeResult> {
    let value = this.windows.get(key);
    if (!value || value.resetAt <= now) {
      if (!value && this.windows.size >= this.maxEntries) {
        for (const [storedKey, stored] of this.windows) {
          if (stored.resetAt <= now || this.windows.size >= this.maxEntries) this.windows.delete(storedKey);
          if (this.windows.size < this.maxEntries) break;
        }
      }
      value = { count: 0, resetAt: now + windowMs };
      this.windows.set(key, value);
    }
    value.count += 1;
    return { ...value };
  }
  clear() { this.windows.clear(); }
}

export class RedisRateLimitStore implements RateLimitStore {
  private client?: ReturnType<typeof createClient>;
  private connecting?: Promise<ReturnType<typeof createClient>>;
  private readonly circuit = new CooldownCircuit();
  constructor(private readonly url: string) {}
  private async connection() {
    if (this.circuit.isOpen()) throw new RedisRateLimitCircuitOpenError("Redis rate-limit circuit is open");
    if (this.client?.isReady) return this.client;
    if (!this.connecting) {
      const client = createClient({ url: this.url, socket: { connectTimeout: 500, reconnectStrategy: false } });
      client.on("error", () => undefined);
      this.connecting = client.connect().then(() => (this.client = client)).finally(() => { this.connecting = undefined; });
    }
    return this.connecting;
  }
  async consume(key: string, windowMs: number): Promise<ConsumeResult> {
    try {
      const client = await this.connection();
      const result = await client.eval(
        "local n=redis.call('INCR',KEYS[1]); local ttl=redis.call('PTTL',KEYS[1]); if n==1 or ttl<0 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); ttl=tonumber(ARGV[1]); end; return {n,ttl}",
        { keys: [key], arguments: [String(windowMs)] },
      ) as [number, number];
      return { count: Number(result[0]), resetAt: Date.now() + Number(result[1]) };
    } catch (error) {
      if (!(error instanceof RedisRateLimitCircuitOpenError)) {
        if (this.circuit.trip()) logServer("warn", "redis_rate_limit_unavailable", { errorName: error instanceof Error ? error.name : "UnknownError", retryAfterMs: 30_000 });
      }
      throw error;
    }
  }
  async close(): Promise<void> {
    if (this.client?.isOpen) await this.client.quit();
    this.client = undefined;
  }
}

const fallbackStore = new MemoryRateLimitStore();
let distributedStore: RateLimitStore | undefined;

function clientKey(request: Request, userId?: string): string {
  const trustedProxy = process.env.TRUSTED_PROXY === "true";
  const forwarded = trustedProxy ? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() : undefined;
  const realIp = trustedProxy ? request.headers.get("x-real-ip")?.trim() : undefined;
  const network = forwarded || realIp ||
    `${request.headers.get("user-agent") ?? "unknown"}|${request.headers.get("accept-language") ?? "unknown"}`;
  const secret = process.env.RATE_LIMIT_HMAC_SECRET || process.env.BETTER_AUTH_SECRET || "weekend-compass-development-only";
  return createHmac("sha256", secret).update(`${userId ?? "guest"}|${network}`).digest("hex").slice(0, 32);
}

export function privacySafeRateLimitIdentity(value: string): string {
  const secret = process.env.RATE_LIMIT_HMAC_SECRET || process.env.BETTER_AUTH_SECRET || "weekend-compass-development-only";
  return createHmac("sha256", secret).update(value.trim().toLowerCase()).digest("hex").slice(0, 32);
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  source: "redis" | "fallback";
}

export async function checkRateLimit(
  request: Request,
  policyName: RateLimitPolicyName,
  userId?: string,
  options?: { store?: RateLimitStore; fallbackStore?: RateLimitStore; now?: number },
): Promise<RateLimitDecision> {
  const policy = RATE_LIMIT_POLICIES[policyName];
  const now = options?.now ?? Date.now();
  const identity = clientKey(request, userId);
  const key = `weekend-compass:v1:rate-limit:${policyName}:${identity}`;
  let result: ConsumeResult;
  let source: "redis" | "fallback" = "redis";
  let limit = policy.limit;
  try {
    const store = options?.store ?? (process.env.REDIS_URL?.trim()
      ? distributedStore ??= new RedisRateLimitStore(process.env.REDIS_URL.trim())
      : undefined);
    if (!store) throw new Error("Redis rate limiting is not configured");
    result = await store.consume(key, policy.windowMs, now);
  } catch {
    source = "fallback";
    limit = policy.fallbackLimit;
    result = await (options?.fallbackStore ?? fallbackStore).consume(key, policy.windowMs, now);
  }
  return { allowed: result.count <= limit, limit, remaining: Math.max(0, limit - result.count), resetAt: result.resetAt, source };
}

export function rateLimitHeaders(decision: RateLimitDecision): HeadersInit {
  return {
    "RateLimit-Limit": String(decision.limit),
    "RateLimit-Remaining": String(decision.remaining),
    "RateLimit-Reset": String(Math.max(0, Math.ceil((decision.resetAt - Date.now()) / 1000))),
  };
}

export async function enforceRateLimit(
  request: Request,
  policy: RateLimitPolicyName,
  userId?: string,
  options?: { store?: RateLimitStore; fallbackStore?: RateLimitStore; now?: number },
): Promise<NextResponse | null> {
  const decision = await checkRateLimit(request, policy, userId, options);
  if (decision.allowed) return null;
  const requestId = getOrCreateRequestId(request);
  const retryAfter = Math.max(1, Math.ceil((decision.resetAt - Date.now()) / 1000));
  return NextResponse.json(
    { error: "Too many requests", code: "RATE_LIMITED", requestId },
    { status: 429, headers: { ...rateLimitHeaders(decision), "Retry-After": String(retryAfter), "X-Request-Id": requestId } },
  );
}

export async function enforceIdentifierRateLimit(request: Request, policy: RateLimitPolicyName, identifier: string): Promise<NextResponse | null> {
  const privacySafeIdentifier = privacySafeRateLimitIdentity(identifier);
  const isolated = new Request(request.url, { headers: { "user-agent": "identifier-scope", "accept-language": "neutral" } });
  return enforceRateLimit(isolated, policy, privacySafeIdentifier);
}
