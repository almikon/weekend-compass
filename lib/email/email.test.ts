import { describe, expect, it } from "vitest";
import { getAuthEmailConfig } from ".";
import { renderResetPassword } from "./templates/reset-password";
import { renderVerifyEmail } from "./templates/verify-email";

describe("auth email", () => {
  it("rejects an incomplete enabled provider setup", () => {
    expect(() => getAuthEmailConfig({ AUTH_EMAIL_ENABLED: "true" } as unknown as NodeJS.ProcessEnv)).toThrow(/AUTH_EMAIL_FROM/);
  });

  it("uses safe defaults when delivery is disabled", () => {
    expect(getAuthEmailConfig({} as unknown as NodeJS.ProcessEnv)).toMatchObject({ enabled: false, provider: "resend", verificationTtlSeconds: 3600, resetTtlSeconds: 3600 });
  });

  it("renders auth links without secret fields", () => {
    const verify = renderVerifyEmail("https://example.test/verify?token=opaque", 3600);
    const reset = renderResetPassword("https://example.test/reset?token=opaque", 3600);
    expect(`${verify.html}${reset.html}`).not.toMatch(/password|cookie|oauth/i);
    expect(verify.text).toContain("https://example.test/verify");
  });
});
