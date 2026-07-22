export const CONSENT_VERSION = "2026-07-22.v1";
export type ConsentDecision = { version: string; analytics: boolean; decidedAt: string };
export function parseConsent(raw: string | null): ConsentDecision | null { if (!raw) return null; try { const value = JSON.parse(raw) as Partial<ConsentDecision>; return value.version === CONSENT_VERSION && typeof value.analytics === "boolean" && typeof value.decidedAt === "string" ? value as ConsentDecision : null; } catch { return null; } }
export function analyticsConsent(): boolean { return typeof window !== "undefined" && parseConsent(localStorage.getItem("weekend-compass.consent"))?.analytics === true; }
