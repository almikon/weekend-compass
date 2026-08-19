import { metrics } from "@opentelemetry/api";

export type AuthMethod = "password" | "google" | "passkey" | "totp" | "recovery_code" | "session" | "unknown";
export type AuthOperation = "sign_in" | "sign_up" | "verify_email" | "password_reset_request" | "password_reset_complete" | "oauth_callback" | "session_revoke" | "account_delete" | "security_change" | "other";
export type AuthOutcome = "success" | "failure" | "rate_limited" | "locked" | "unavailable";
export type EmailPurpose = "verify_email" | "reset_password" | "security_notification";

const meter = metrics.getMeter("weekend-compass");
const authRequests = meter.createCounter("weekend_compass.auth.requests");
const authDuration = meter.createHistogram("weekend_compass.auth.duration", { unit: "ms" });
const emailDeliveries = meter.createCounter("weekend_compass.auth.email.deliveries");
const emailDuration = meter.createHistogram("weekend_compass.auth.email.duration", { unit: "ms" });
const productFunnel = meter.createCounter("weekend_compass.account.funnel");

let lastEmailResult: { outcome: "accepted" | "rejected"; at: string } | null = null;

export function recordAuthRequest(operation: AuthOperation, method: AuthMethod, outcome: AuthOutcome, durationMs: number): void {
  authRequests.add(1, { operation, method, outcome });
  authDuration.record(durationMs, { operation, method, outcome });
}

export function recordAuthEmail(purpose: EmailPurpose, outcome: "accepted" | "rejected", durationMs: number): void {
  emailDeliveries.add(1, { purpose, provider: "resend", outcome });
  emailDuration.record(durationMs, { purpose, provider: "resend", outcome });
  lastEmailResult = { outcome, at: new Date().toISOString() };
}

export function getPassiveEmailHealth(): { configured: boolean; status: "disabled" | "configured" | "degraded"; lastOutcome?: "accepted" | "rejected"; lastObservedAt?: string } {
  const configured = process.env.AUTH_EMAIL_ENABLED === "true" && Boolean(process.env.AUTH_EMAIL_FROM && process.env.RESEND_API_KEY);
  return {
    configured,
    status: !configured ? "disabled" : lastEmailResult?.outcome === "rejected" ? "degraded" : "configured",
    ...(lastEmailResult ? { lastOutcome: lastEmailResult.outcome, lastObservedAt: lastEmailResult.at } : {}),
  };
}

export const ACCOUNT_FUNNEL_EVENTS = ["signup_started", "signup_completed", "email_verified", "first_login", "first_favorite", "first_repeated_search"] as const;
export type AccountFunnelEvent = typeof ACCOUNT_FUNNEL_EVENTS[number];

export function recordAccountFunnelEvent(event: AccountFunnelEvent): void {
  productFunnel.add(1, { event });
}

export function classifyAuthPath(path: string): { operation: AuthOperation; method: AuthMethod } {
  if (path.endsWith("/sign-in/email")) return { operation: "sign_in", method: "password" };
  if (path.endsWith("/sign-up/email")) return { operation: "sign_up", method: "password" };
  if (path.includes("/passkey/") || path.endsWith("/sign-in/passkey")) return { operation: path.includes("sign-in") ? "sign_in" : "security_change", method: "passkey" };
  if (path.includes("/two-factor/verify-totp")) return { operation: "sign_in", method: "totp" };
  if (path.includes("/two-factor/verify-backup-code")) return { operation: "sign_in", method: "recovery_code" };
  if (path.endsWith("/callback/google")) return { operation: "oauth_callback", method: "google" };
  if (path.endsWith("/sign-in/social")) return { operation: "sign_in", method: "google" };
  if (path.endsWith("/send-verification-email")) return { operation: "verify_email", method: "password" };
  if (path.endsWith("/request-password-reset")) return { operation: "password_reset_request", method: "password" };
  if (path.endsWith("/reset-password")) return { operation: "password_reset_complete", method: "password" };
  if (path.includes("/revoke-")) return { operation: "session_revoke", method: "session" };
  return { operation: "other", method: "unknown" };
}
