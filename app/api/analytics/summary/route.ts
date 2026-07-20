import { NextResponse } from "next/server";
import { getAnalyticsEvents } from "../../../../lib/analytics";
import { calculateAnalyticsMetrics } from "../../../../lib/analytics-metrics";

export async function GET() {
  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    retention: "rolling 24 hours; process-local",
    metrics: calculateAnalyticsMetrics(getAnalyticsEvents()),
  });
}
