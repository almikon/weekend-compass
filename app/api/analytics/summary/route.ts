import { NextResponse } from "next/server";
import { getAnalyticsMetrics } from "../../../../lib/analytics";
import { enforceRateLimit } from "../../../../lib/security/rate-limit";

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, "read");
  if (limited) return limited;
  const { metrics, retention } = await getAnalyticsMetrics();
  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    retention,
    metrics,
  });
}
