import { SpanStatusCode, metrics, trace, type Attributes } from "@opentelemetry/api";

const forbiddenKey = /(authorization|cookie|token|secret|password|api.?key|email|oauth.?subject|account.?id|session.?id|ip.?address|latitude|longitude|coordinates|payload|url|recovery|backup.?code|totp|one.?time.?code)/i;
const allowedLabels = {
  outcome: new Set(["success", "empty", "error"]),
  provider: new Set(["overpass", "open-meteo", "osrm", "opentripmap", "postgres", "redis", "analytics"]),
  fallback: new Set(["none", "candidates", "weather", "routing", "places", "mixed"]),
  cache: new Set(["hit", "miss", "error"]),
} as const;

export function scrubTelemetryAttributes(input: Record<string, unknown>): Attributes {
  const output: Attributes = {};
  for (const [key, value] of Object.entries(input)) {
    if (forbiddenKey.test(key)) continue;
    if (typeof value === "string" && (/https?:\/\//i.test(value) || /@/.test(value))) continue;
    if (["string", "number", "boolean"].includes(typeof value)) output[key] = value as string | number | boolean;
  }
  return output;
}

const tracer = trace.getTracer("weekend-compass");
const meter = metrics.getMeter("weekend-compass");
const searches = meter.createCounter("weekend_compass.searches");
const duration = meter.createHistogram("weekend_compass.search.duration", { unit: "ms" });
const providerCalls = meter.createCounter("weekend_compass.provider.calls");
const providerDuration = meter.createHistogram("weekend_compass.provider.duration", { unit: "ms" });

export async function withSpan<T>(name: string, attributes: Record<string, unknown>, operation: () => Promise<T>): Promise<T> {
  return tracer.startActiveSpan(name, { attributes: scrubTelemetryAttributes(attributes) }, async (span) => {
    const started = performance.now();
    try {
      const result = await operation();
      span.setStatus({ code: SpanStatusCode.OK });
      return result;
    } catch (error) {
      span.recordException(error instanceof Error ? error : new Error("Unknown error"));
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      const provider = attributes.provider;
      if (typeof provider === "string" && allowedLabels.provider.has(provider as never)) {
        providerCalls.add(1, { provider });
        providerDuration.record(performance.now() - started, { provider });
      }
      span.end();
    }
  });
}

export function recordSearchMetric(outcome: "success" | "empty" | "error", durationMs: number, fallback: "none" | "candidates" | "weather" | "routing" | "places" | "mixed" = "none") {
  searches.add(1, { outcome, fallback });
  duration.record(durationMs, { outcome });
}

export function traceCorrelation() {
  const context = trace.getActiveSpan()?.spanContext();
  return context?.traceId ? { traceId: context.traceId, spanId: context.spanId } : {};
}

export function captureException(error: unknown, attributes: Record<string, unknown> = {}) {
  const exception = error instanceof Error ? error : new Error("Unknown error");
  const span = trace.getActiveSpan();
  span?.recordException(exception);
  console.error(JSON.stringify({ timestamp: new Date().toISOString(), level: "error", event: "unhandled_exception", errorName: exception.name, ...traceCorrelation(), ...scrubTelemetryAttributes(attributes) }));
}
