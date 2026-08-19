import { describe, expect, it, vi } from "vitest";
import { classifyAuthPath, getPassiveEmailHealth, recordAuthEmail } from "./auth-observability";

describe("auth observability", () => {
  it("uses bounded categories rather than identity labels", () => {
    expect(classifyAuthPath("/api/auth/sign-in/email")).toEqual({ operation: "sign_in", method: "password" });
    expect(classifyAuthPath("/api/auth/callback/google")).toEqual({ operation: "oauth_callback", method: "google" });
    expect(classifyAuthPath("/api/auth/two-factor/verify-backup-code").method).toBe("recovery_code");
  });

  it("reports email health passively without configuration values", () => {
    vi.stubEnv("AUTH_EMAIL_ENABLED", "true"); vi.stubEnv("AUTH_EMAIL_FROM", "noreply@example.test"); vi.stubEnv("RESEND_API_KEY", "secret");
    recordAuthEmail("verify_email", "rejected", 12);
    const health = getPassiveEmailHealth();
    expect(health).toMatchObject({ configured: true, status: "degraded", lastOutcome: "rejected" });
    expect(JSON.stringify(health)).not.toMatch(/secret|noreply/);
    vi.unstubAllEnvs();
  });
});
