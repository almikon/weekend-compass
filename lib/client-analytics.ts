"use client";

import { ANALYTICS_SCHEMA_VERSION, type ClientAnalyticsEvent } from "./analytics-events";
import { analyticsConsent } from "./consent";

const SESSION_KEY = "weekend-compass.analytics-session";

export function getAnonymousSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_KEY);
    if (existing) return existing;
    const created = crypto.randomUUID();
    sessionStorage.setItem(SESSION_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export function createSearchIdentity() {
  return { searchId: crypto.randomUUID(), anonymousSessionId: getAnonymousSessionId() };
}

function optedOut(): boolean {
  try {
    return localStorage.getItem("weekend-compass.analytics") === "off" || navigator.doNotTrack === "1";
  } catch {
    return false;
  }
}

type ClientEventInput = ClientAnalyticsEvent extends infer Event
  ? Event extends ClientAnalyticsEvent
    ? Omit<Event, "eventId" | "schemaVersion" | "occurredAt" | "anonymousSessionId" | "requestId">
    : never
  : never;

export function trackClientEvent(event: ClientEventInput): void {
  if (optedOut() || !analyticsConsent()) return;
  const payload = JSON.stringify({
    ...event,
    eventId: crypto.randomUUID(),
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    occurredAt: new Date().toISOString(),
    anonymousSessionId: getAnonymousSessionId(),
  });
  try {
    if (navigator.sendBeacon?.("/api/analytics/events", new Blob([payload], { type: "application/json" }))) return;
    void fetch("/api/analytics/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Product actions must remain available when analytics is unavailable.
  }
}
