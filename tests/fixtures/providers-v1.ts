import type { SearchResponse } from "../../lib/types";

export const geocodeSuccessV1 = [{ id: "gb-london", name: "London", admin1: "England", country: "United Kingdom", latitude: 51.5074, longitude: -0.1278 }];
export const geocodeEmptyV1: typeof geocodeSuccessV1 = [];

export const searchSuccessV1: SearchResponse = {
  searchId: "00000000-0000-4000-8000-000000000017",
  generatedAt: "2026-07-18T10:00:00.000Z",
  warnings: [],
  destinations: [{
    id: "cambridge", name: "Cambridge", country: "United Kingdom", coordinates: { latitude: 52.2053, longitude: 0.1218 },
    distanceKm: 98, estimatedDriveMinutes: 95, routingSource: "routing-provider", score: 86,
    weatherScore: 90, attractionsScore: 82, travelScore: 84, preferenceScore: 88,
    scoreBreakdown: { weather: 90, attractions: 82, travel: 84, preference: 88, weights: { weather: .4, attractions: .2, travel: .25, preference: .15 }, weighted: { weather: 36, attractions: 16.4, travel: 21, preference: 13.2 }, total: 86 },
    summary: "Солнечные выходные и короткая дорога.", explanation: { summary: "Лучший баланс", reasons: ["Мало дождя", "Недалеко"], drawback: "Популярно по выходным" },
    weather: [{ date: "2026-07-25", minTemperature: 15, maxTemperature: 24, rainProbability: 10, precipitation: 0, windSpeed: 12, cloudCover: 20, weatherCode: 1, description: "Ясно" }],
    attractions: [{ name: "Botanic Garden", category: "nature", source: "opentripmap" }], attractionsStatus: "live", source: "live",
  }],
};

export const searchPartialV1: SearchResponse = {
  ...searchSuccessV1,
  warnings: ["Погода для части направлений недоступна", "Маршрут рассчитан приблизительно"],
  destinations: [{ ...searchSuccessV1.destinations[0], routingSource: "estimate", attractions: [{ name: "Прогулка по центру", category: "city", source: "fallback" }], attractionsStatus: "fallback", source: "fallback" }],
};

export const providerCasesV1: {
  success: SearchResponse; empty: SearchResponse; partial: SearchResponse;
  malformed: unknown; timeout: { error: string }; rateLimit: { error: string }; unavailable: { error: string };
} = {
  success: searchSuccessV1,
  empty: { ...searchSuccessV1, destinations: [] },
  partial: searchPartialV1,
  malformed: { destinations: "not-an-array" },
  timeout: { error: "Provider timeout" },
  rateLimit: { error: "Too many requests" },
  unavailable: { error: "Provider unavailable" },
} as const;
