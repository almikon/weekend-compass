import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, parseConsent } from "./consent";
describe("consent", () => { it("rejects missing, malformed and obsolete decisions", () => { expect(parseConsent(null)).toBeNull(); expect(parseConsent("bad")).toBeNull(); expect(parseConsent(JSON.stringify({ version: "old", analytics: true, decidedAt: "now" }))).toBeNull(); }); it("accepts an explicit current decision", () => expect(parseConsent(JSON.stringify({ version: CONSENT_VERSION, analytics: false, decidedAt: "2026-07-22T00:00:00Z" }))?.analytics).toBe(false)); });
