import { analyticsEventSchema, type AnalyticsEvent } from "./analytics-events";
import { logServer } from "./logger";
import { PostgresAnalyticsSink, getRepositories } from "./storage";
import { calculateAnalyticsMetrics, type AnalyticsMetrics } from "./analytics-metrics";

export interface AnalyticsSink {
  track(event: AnalyticsEvent): void | Promise<void>;
}

export class NoopAnalyticsSink implements AnalyticsSink {
  track(): void {}
}

export class InMemoryAnalyticsSink implements AnalyticsSink {
  private events: AnalyticsEvent[] = [];

  constructor(private readonly maxEvents = 5_000, private readonly retentionMs = 24 * 60 * 60 * 1_000) {}

  track(event: AnalyticsEvent): void {
    const cutoff = Date.now() - this.retentionMs;
    this.events = [...this.events.filter((item) => Date.parse(item.occurredAt) >= cutoff), event].slice(-this.maxEvents);
  }

  snapshot(): readonly AnalyticsEvent[] {
    return [...this.events];
  }

  clear(): void {
    this.events = [];
  }
}

const globalStore = globalThis as typeof globalThis & { __weekendCompassAnalytics?: InMemoryAnalyticsSink };
const memorySink = globalStore.__weekendCompassAnalytics ?? new InMemoryAnalyticsSink();
globalStore.__weekendCompassAnalytics = memorySink;
const postgresSink = new PostgresAnalyticsSink();

function analyticsIsEnabled(): boolean {
  if (process.env.ANALYTICS_ENABLED === "false") return false;
  if (process.env.NODE_ENV !== "production") return process.env.ANALYTICS_ENABLED === "true";
  return process.env.VERCEL_ENV !== "preview";
}

export function getAnalyticsSink(): AnalyticsSink {
  if (!analyticsIsEnabled()) return new NoopAnalyticsSink();
  return process.env.DATABASE_URL ? postgresSink : memorySink;
}

export async function getAnalyticsMetrics(): Promise<{ metrics: AnalyticsMetrics; retention: string }> {
  if (analyticsIsEnabled() && process.env.DATABASE_URL) {
    return { metrics: await getRepositories().analytics.metrics(), retention: `${process.env.DATA_RETENTION_DAYS ?? 90} days; PostgreSQL` };
  }
  return { metrics: calculateAnalyticsMetrics(getAnalyticsEvents()), retention: "rolling 24 hours; process-local" };
}

export function getAnalyticsEvents(): readonly AnalyticsEvent[] {
  return analyticsIsEnabled() ? memorySink.snapshot() : [];
}

export function safeTrack(input: unknown, sink: AnalyticsSink = getAnalyticsSink()): void {
  const parsed = analyticsEventSchema.safeParse(input);
  if (!parsed.success) {
    logServer("warn", "analytics_event_rejected", { issueCount: parsed.error.issues.length });
    return;
  }
  try {
    Promise.resolve(sink.track(parsed.data)).catch(() => {
      logServer("warn", "analytics_sink_failed");
    });
  } catch {
    logServer("warn", "analytics_sink_failed");
  }
}
