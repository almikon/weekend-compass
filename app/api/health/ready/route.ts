import { NextResponse } from "next/server";
import { getProviderConfigurationHealth } from "@/lib/config";

export function GET() {
  const health = getProviderConfigurationHealth();
  const production = process.env.APP_ENV === "production";
  const dependenciesConfigured = Boolean(process.env.DATABASE_URL && process.env.REDIS_URL);
  const ready = !production || dependenciesConfigured;
  return NextResponse.json({ service: "weekend-compass", status: ready ? health.status : "not-ready", database: process.env.DATABASE_URL ? "configured" : "optional", redis: process.env.REDIS_URL ? "configured" : "optional" }, { status: ready ? 200 : 503, headers: { "cache-control": "no-store" } });
}
