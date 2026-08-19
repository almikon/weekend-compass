import { afterEach, describe, expect, it, vi } from "vitest";
import { logServer, sanitizeLogValue } from "./logger";

describe("safe structured logging", () => {
  afterEach(() => vi.restoreAllMocks());

  it("redacts secret fields and query parameters", () => {
    expect(
      sanitizeLogValue({
        apiKey: "super-secret",
        url: "https://example.test/path?apikey=super-secret&language=ru",
      }),
    ).toEqual({
      apiKey: "[REDACTED]",
      url: "https://example.test/path?apikey=%5BREDACTED%5D&language=ru",
    });
  });

  it("never writes a supplied API key to the console", () => {
    const output = vi.spyOn(console, "error").mockImplementation(() => undefined);
    logServer("error", "provider_failed", {
      apiKey: "must-not-leak",
      url: "https://example.test?apikey=must-not-leak",
    });

    expect(output).toHaveBeenCalledOnce();
    expect(output.mock.calls[0][0]).not.toContain("must-not-leak");
    expect(JSON.parse(output.mock.calls[0][0])).toMatchObject({
      level: "error",
      event: "provider_failed",
      apiKey: "[REDACTED]",
    });
  });

  it("redacts recovery codes and TOTP secrets", () => {
    expect(sanitizeLogValue({ recoveryCodes: ["must-not-leak"], totpSecret: "seed", email: "person@example.test", accountId: "subject", ipAddress: "203.0.113.1" })).toEqual({ recoveryCodes: "[REDACTED]", totpSecret: "[REDACTED]", email: "[REDACTED]", accountId: "[REDACTED]", ipAddress: "[REDACTED]" });
  });
});
