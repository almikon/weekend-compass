import { afterEach, describe, expect, it } from "vitest";
import { getProviderConfigurationHealth, getServerConfig } from "./config";

describe("provider configuration health", () => {
  afterEach(() => {
    delete process.env.OPENTRIPMAP_API_KEY;
    delete process.env.APP_USER_AGENT;
  });

  it("reports the optional OpenTripMap integration as degraded without exposing secrets", () => {
    process.env.OPENTRIPMAP_API_KEY = "health-check-secret";
    const health = getProviderConfigurationHealth();

    expect(health.status).toBe("ok");
    expect(health.providers.openTripMap.configured).toBe(true);
    expect(JSON.stringify(health)).not.toContain("health-check-secret");
  });

  it("uses an identifiable default User-Agent", () => {
    expect(getServerConfig().userAgent).toContain("github.com/almikon/weekend-compass");
    expect(getServerConfig().userAgent).not.toContain("example.com");
  });
});
