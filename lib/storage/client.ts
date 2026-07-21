import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export type AppDatabase = NodePgDatabase<typeof schema>;

const globalStore = globalThis as typeof globalThis & {
  __weekendCompassPool?: Pool;
  __weekendCompassDb?: AppDatabase;
};

function databaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (!value) throw new Error("DATABASE_URL is not configured");
  return value;
}

function poolMax(): number {
  const value = Number(process.env.DATABASE_POOL_MAX ?? 10);
  return Number.isInteger(value) && value >= 1 && value <= 100 ? value : 10;
}

export function getPool(): Pool {
  if (!globalStore.__weekendCompassPool) {
    globalStore.__weekendCompassPool = new Pool({
      connectionString: databaseUrl(),
      max: poolMax(),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: true } : undefined,
    });
  }
  return globalStore.__weekendCompassPool;
}

export function getDatabase(): AppDatabase {
  if (!globalStore.__weekendCompassDb) globalStore.__weekendCompassDb = drizzle(getPool(), { schema });
  return globalStore.__weekendCompassDb;
}

export async function closeDatabase(): Promise<void> {
  await globalStore.__weekendCompassPool?.end();
  delete globalStore.__weekendCompassPool;
  delete globalStore.__weekendCompassDb;
}
