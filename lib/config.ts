const DEFAULT_USER_AGENT =
  "WeekendCompass/0.2 (+https://github.com/almikon/weekend-compass)";

export interface ProviderConfigurationHealth {
  status: "ok" | "degraded";
  providers: {
    openMeteo: { configured: true };
    overpass: { configured: true };
    openTripMap: { configured: boolean; optional: true };
  };
  userAgent: { configured: boolean };
}

export function getServerConfig() {
  return {
    userAgent: process.env.APP_USER_AGENT?.trim() || DEFAULT_USER_AGENT,
    openTripMapApiKey: process.env.OPENTRIPMAP_API_KEY?.trim() || undefined,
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
      openTripMap: { configured: openTripMapConfigured, optional: true },
    },
    userAgent: { configured: Boolean(config.userAgent) },
  };
}
