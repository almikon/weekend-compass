const DEFAULT_USER_AGENT =
  "WeekendCompass/0.2 (+https://github.com/almikon/weekend-compass)";
const DEFAULT_ROUTING_API_BASE_URL = "https://router.project-osrm.org";

export interface ProviderConfigurationHealth {
  status: "ok" | "degraded";
  providers: {
    openMeteo: { configured: true };
    overpass: { configured: true };
    osrm: { configured: true; endpoint: "demo" | "custom" };
    openTripMap: { configured: boolean; optional: true };
  };
  userAgent: { configured: boolean };
  cache: { mode: "redis" | "process-local"; required: false };
}

export function getServerConfig() {
  const mockBase = process.env.APP_ENV !== "production" ? process.env.PROVIDER_MOCK_BASE_URL?.trim().replace(/\/$/, "") : undefined;
  return {
    userAgent: process.env.APP_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
    openTripMapApiKey: process.env.OPENTRIPMAP_API_KEY?.trim() || undefined,
    routingApiBaseUrl:
      mockBase || process.env.ROUTING_API_BASE_URL?.trim().replace(/\/$/, "") || DEFAULT_ROUTING_API_BASE_URL,
    geocodingApiBaseUrl: mockBase || "https://geocoding-api.open-meteo.com",
    weatherApiBaseUrl: mockBase || "https://api.open-meteo.com",
    overpassApiBaseUrl: mockBase || "https://overpass-api.de",
    openTripMapApiBaseUrl: mockBase || "https://api.opentripmap.com",
  };
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function getCandidateGeneratorDefaults() {
  return {
    maxCandidates: positiveInteger(process.env.CANDIDATE_LIMIT, 28),
    minPopulation: positiveInteger(process.env.CANDIDATE_MIN_POPULATION, 5_000),
    geographicSectors: positiveInteger(process.env.CANDIDATE_GEOGRAPHIC_SECTORS, 8),
  };
}

export function getProviderConfigurationHealth(): ProviderConfigurationHealth {
  const config = getServerConfig();
  const openTripMapConfigured = Boolean(config.openTripMapApiKey);
  return {
    status: openTripMapConfigured ? "ok" : "degraded",
    providers: {
      openMeteo: { configured: true },
      overpass: { configured: true },
      osrm: {
        configured: true,
        endpoint: config.routingApiBaseUrl === DEFAULT_ROUTING_API_BASE_URL ? "demo" : "custom",
      },
      openTripMap: { configured: openTripMapConfigured, optional: true },
    },
    userAgent: { configured: Boolean(config.userAgent) },
    cache: { mode: process.env.REDIS_URL?.trim() ? "redis" : "process-local", required: false },
  };
}
