import { afterEach, describe, expect, it, vi } from "vitest";
import { isAuthConfigured, isGoogleAuthConfigured } from "./auth";

describe("auth configuration boundaries", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("enables email/password without Google credentials", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://localhost/weekend_test");
    vi.stubEnv("BETTER_AUTH_SECRET", "x".repeat(32));
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(isAuthConfigured()).toBe(true);
    expect(isGoogleAuthConfigured()).toBe(false);
  });

  it("requires both Google credentials before exposing Google sign-in", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(isGoogleAuthConfigured()).toBe(false);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
    expect(isGoogleAuthConfigured()).toBe(true);
  });
});
