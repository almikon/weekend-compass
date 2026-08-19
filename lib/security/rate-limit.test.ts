import { describe, expect, it } from "vitest";
import { checkRateLimit, enforceRateLimit, MemoryRateLimitStore, RATE_LIMIT_POLICIES, type RateLimitStore } from "./rate-limit";

const request = () => new Request("http://localhost/api/search", {
  headers: { "user-agent": "security-test", "accept-language": "ru" },
});

describe("rate limiter", () => {
  it("enforces the policy and resets the window", async () => {
    const store = new MemoryRateLimitStore();
    const policy = RATE_LIMIT_POLICIES.search;
    for (let count = 0; count < policy.limit; count++) {
      expect((await checkRateLimit(request(), "search", undefined, { store, now: 1_000 })).allowed).toBe(true);
    }
    expect((await checkRateLimit(request(), "search", undefined, { store, now: 1_000 })).allowed).toBe(false);
    expect((await checkRateLimit(request(), "search", undefined, { store, now: 1_000 + policy.windowMs })).allowed).toBe(true);
  });

  it("counts concurrent requests atomically", async () => {
    const store = new MemoryRateLimitStore();
    const decisions = await Promise.all(Array.from({ length: 20 }, () =>
      checkRateLimit(request(), "search", undefined, { store, now: 2_000 })));
    expect(decisions.filter((item) => item.allowed)).toHaveLength(RATE_LIMIT_POLICIES.search.limit);
  });

  it("bounds fallback memory and evicts the oldest window", async () => {
    const store = new MemoryRateLimitStore(1);
    await store.consume("first", 60_000, 1_000);
    await store.consume("second", 60_000, 1_000);
    expect((await store.consume("first", 60_000, 1_000)).count).toBe(1);
  });

  it("uses a stricter local policy when Redis fails", async () => {
    const failing: RateLimitStore = { consume: async () => { throw new Error("offline"); } };
    const fallback = new MemoryRateLimitStore();
    const decisions = [];
    for (let count = 0; count <= RATE_LIMIT_POLICIES.search.fallbackLimit; count++) {
      decisions.push(await checkRateLimit(request(), "search", undefined, { store: failing, fallbackStore: fallback, now: 3_000 }));
    }
    expect(decisions[0]).toMatchObject({ allowed: true, source: "fallback", limit: 5 });
    expect(decisions.at(-1)?.allowed).toBe(false);
  });

  it("keeps endpoint policies distinct", () => {
    expect(RATE_LIMIT_POLICIES.search.limit).toBeLessThan(RATE_LIMIT_POLICIES.geocode.limit);
    expect(RATE_LIMIT_POLICIES.account.windowMs).toBeGreaterThan(RATE_LIMIT_POLICIES.auth.windowMs);
    expect(RATE_LIMIT_POLICIES.authVerifyResend.limit).toBeLessThan(RATE_LIMIT_POLICIES.authSignIn.limit);
  });

  it("returns a safe 429 contract with retry and request headers", async () => {
    const store = new MemoryRateLimitStore();
    let response = null;
    for (let count = 0; count <= RATE_LIMIT_POLICIES.search.limit; count++) {
      response = await enforceRateLimit(request(), "search", undefined, { store });
    }
    expect(response?.status).toBe(429);
    expect(response?.headers.get("retry-after")).toBeTruthy();
    expect(response?.headers.get("ratelimit-limit")).toBe("10");
    expect(response?.headers.get("x-request-id")).toBeTruthy();
    await expect(response?.json()).resolves.toMatchObject({ code: "RATE_LIMITED" });
  });
});
