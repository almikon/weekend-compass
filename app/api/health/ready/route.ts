import { NextResponse } from "next/server";
import { getProviderConfigurationHealth } from "@/lib/config";
import { checkReadiness } from "@/lib/dependency-health";

export async function GET() {
  const health = getProviderConfigurationHealth();
  const dependencies = await checkReadiness();
  return NextResponse.json(
    { service: "weekend-compass", status: dependencies.ready ? health.status : "not-ready", database: dependencies.database, redis: dependencies.redis, auth: dependencies.auth, email: dependencies.email, google: dependencies.google },
    { status: dependencies.ready ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
