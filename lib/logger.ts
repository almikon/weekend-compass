import { getRequestId } from "./request-context";
import { traceCorrelation } from "./observability";

type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY = /(api[-_]?key|authorization|cookie|password|secret|token|email|oauth.?subject|account.?id|session.?id|ip.?address|recovery|backup.?code|totp|one.?time.?code)/i;
const SENSITIVE_QUERY_PARAM = /^(apikey|api_key|key|token|access_token)$/i;

function redactUrl(value: string): string {
  try {
    const url = new URL(value);
    for (const key of url.searchParams.keys()) {
      if (SENSITIVE_QUERY_PARAM.test(key)) url.searchParams.set(key, "[REDACTED]");
    }
    return url.toString();
  } catch {
    return value;
  }
}

export function sanitizeLogValue(value: unknown, key = ""): unknown {
  if (SENSITIVE_KEY.test(key)) return "[REDACTED]";
  if (typeof value === "string") return value.startsWith("http") ? redactUrl(value) : value;
  if (Array.isArray(value)) return value.map((item) => sanitizeLogValue(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([nestedKey, nestedValue]) => [
        nestedKey,
        sanitizeLogValue(nestedValue, nestedKey),
      ]),
    );
  }
  return value;
}

export function logServer(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  const sanitizedFields = sanitizeLogValue(fields) as Record<string, unknown>;
  const record = {
    timestamp: new Date().toISOString(),
    level,
    event,
    requestId: getRequestId(),
    ...traceCorrelation(),
    ...sanitizedFields,
  };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
