import { analyticsConsent } from "./consent";
import type { AccountFunnelEvent } from "./auth-observability";

export function trackAccountFunnel(event: AccountFunnelEvent, once = false): void {
  if (typeof window === "undefined" || !analyticsConsent()) return;
  const marker = `weekend-compass.funnel.${event}`;
  if (once && localStorage.getItem(marker)) return;
  if (once) localStorage.setItem(marker, "1");
  void fetch("/api/analytics/account", {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", "X-Analytics-Consent": "granted" },
    body: JSON.stringify({ event }),
  }).catch(() => undefined);
}
