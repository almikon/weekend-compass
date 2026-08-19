import { pingSharedCache } from "./cache/redis-cache";
import { getPool } from "./storage/client";
import { getPassiveEmailHealth } from "./auth-observability";

export type DependencyStatus = "ready" | "optional" | "required" | "unavailable";

export interface ReadinessResult {
  ready: boolean;
  database: DependencyStatus;
  redis: DependencyStatus;
  auth: DependencyStatus;
  email: ReturnType<typeof getPassiveEmailHealth>;
  google: { configured: boolean; callback: "valid" | "invalid" | "not-configured" };
}

interface ReadinessOptions {
  production?: boolean;
  databaseConfigured?: boolean;
  redisConfigured?: boolean;
  checkDatabase?: () => Promise<unknown>;
  checkRedis?: () => Promise<unknown>;
  timeoutMs?: number;
}

async function boundedCheck(check: () => Promise<unknown>, timeoutMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      check(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Dependency check timed out")), timeoutMs); }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function checkReadiness(options: ReadinessOptions = {}): Promise<ReadinessResult> {
  const production = options.production ?? process.env.APP_ENV === "production";
  const databaseConfigured = options.databaseConfigured ?? Boolean(process.env.DATABASE_URL);
  const redisConfigured = options.redisConfigured ?? Boolean(process.env.REDIS_URL);
  const timeoutMs = Math.max(100, options.timeoutMs ?? 1_500);

  const [databaseReady, redisReady] = await Promise.all([
    databaseConfigured
      ? boundedCheck(options.checkDatabase ?? (() => getPool().query("select 1")), timeoutMs)
      : Promise.resolve(false),
    redisConfigured
      ? boundedCheck(options.checkRedis ?? pingSharedCache, timeoutMs)
      : Promise.resolve(false),
  ]);

  const database: DependencyStatus = databaseConfigured ? (databaseReady ? "ready" : "unavailable") : production ? "required" : "optional";
  const redis: DependencyStatus = redisConfigured ? (redisReady ? "ready" : "unavailable") : production ? "required" : "optional";
  const authConfigured = Boolean(process.env.BETTER_AUTH_SECRET && process.env.DATABASE_URL);
  const auth: DependencyStatus = authConfigured ? "ready" : production ? "required" : "optional";
  const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  let callback: "valid" | "invalid" | "not-configured" = googleConfigured ? "invalid" : "not-configured";
  if (googleConfigured) {
    try { callback = new URL("/api/auth/callback/google", process.env.BETTER_AUTH_URL).origin === new URL(process.env.BETTER_AUTH_URL!).origin ? "valid" : "invalid"; }
    catch { callback = "invalid"; }
  }
  return {
    ready: database !== "required" && database !== "unavailable" && redis !== "required" && redis !== "unavailable" && auth !== "required",
    database, redis, auth, email: getPassiveEmailHealth(), google: { configured: googleConfigured, callback },
  };
}
