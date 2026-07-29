import { afterEach, describe, expect, it } from "vitest";
import { getProviderConfigurationHealth, getServerConfig } from "./config";

describe("provider configuration health", () => {
  afterEach(() => {
    delete process.env.OPENTRIPMAP_API_KEY;
    delete process.env.APP_USER_AGENT;
    delete process.env.ROUTING_API_BASE_URL;
    delete process.env.PROVIDER_MOCK_BASE_URL;
    delete process.env.APP_ENV;
  });

  it("allows provider mocks outside production and ignores them in production", () => {
    process.env.PROVIDER_MOCK_BASE_URL = "http://127.0.0.1:4100/";
    expect(getServerConfig().weatherApiBaseUrl).toBe("http://127.0.0.1:4100");
    process.env.APP_ENV = "production";
    expect(getServerConfig().weatherApiBaseUrl).toBe("https://api.open-meteo.com");
  });

  it("keeps the OpenStreetMap fallback ready and never exposes an optional OpenTripMap key", () => {
    const fallbackHealth = getProviderConfigurationHealth();
    expect(fallbackHealth.status).toBe("ok");
    expect(fallbackHealth.providers.openTripMap.configured).toBe(false);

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

  it("reports whether routing uses the public demo or a custom endpoint", () => {
    expect(getProviderConfigurationHealth().providers.osrm.endpoint).toBe("demo");
    process.env.ROUTING_API_BASE_URL = "https://routing.internal.example/";

    expect(getServerConfig().routingApiBaseUrl).toBe("https://routing.internal.example");
    expect(getProviderConfigurationHealth().providers.osrm.endpoint).toBe("custom");
  });
});
