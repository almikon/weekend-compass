import { afterEach, describe, expect, it, vi } from "vitest";
import { createFreshAuthValue, isFreshAuthValue } from "./fresh-session";

describe("fresh authentication proof", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("accepts 9:59 and rejects 10:01 or another session", () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret".repeat(4));
    const proof = createFreshAuthValue("session-a", 1_000);
    expect(isFreshAuthValue(proof, "session-a", 600, 600_000)).toBe(true);
    expect(isFreshAuthValue(proof, "session-a", 600, 602_000)).toBe(false);
    expect(isFreshAuthValue(proof, "session-b", 600, 600_000)).toBe(false);
  });
});
