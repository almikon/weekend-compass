import { NextResponse } from "next/server";
import { getAnalyticsMetrics } from "../../../../lib/analytics";

export async function GET() {
  const { metrics, retention } = await getAnalyticsMetrics();
  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    retention,
    metrics,
  });
}
