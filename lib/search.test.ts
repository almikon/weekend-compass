import { describe, expect, it, vi } from "vitest";
import type { RecommendationProviders } from "./provider-ports";
import { searchDestinations } from "./search";
import type { SearchRequest } from "./types";

const request: SearchRequest = {
  searchId: "00000000-0000-4000-8000-000000000002",
  anonymousSessionId: "00000000-0000-4000-8000-000000000001",
  origin: { latitude: 55.7558, longitude: 37.6173 },
  radiusKm: 200,
  dates: ["2026-07-18"],
  activity: "nature",
  weatherPreferences: {
    minimumTemperature: 14,
    maximumRainProbability: 35,
    maximumWindSpeed: 35,
  },
};

describe("searchDestinations", () => {
  it("runs the recommendation use case without network access", async () => {
    const providers: RecommendationProviders = {
      candidates: {
        find: vi.fn().mockResolvedValue([
          {
            id: "kolomna",
            name: "Коломна",
            country: "Россия",
            latitude: 55.0794,
            longitude: 38.7783,
            distanceKm: 115,
            source: "live",
          },
        ]),
      },
      weather: {
        getForecast: vi.fn().mockResolvedValue({
          timezone: "Europe/Moscow",
          days: [
            {
              date: "2026-07-18",
              minTemperature: 16,
              maxTemperature: 24,
              rainProbability: 10,
              precipitation: 0,
              windSpeed: 8,
              weatherCode: 1,
              description: "Преимущественно ясно",
            },
          ],
        }),
      },
      attractions: {
        findAttractions: vi.fn().mockResolvedValue({
          items: [{ name: "Идея: проверить музеи", category: "culture", source: "fallback" }],
          status: "fallback",
        }),
      },
      routing: {
        estimate: vi.fn().mockResolvedValue({
          distanceKm: 121,
          durationMinutes: 130,
          source: "estimate",
        }),
      },
    };

    const response = await searchDestinations(request, providers);

    expect(response.searchId).toBe(request.searchId);
    expect(response.destinations).toHaveLength(1);
    expect(response.destinations[0]).toMatchObject({
      id: "kolomna",
      distanceKm: 121,
      estimatedDriveMinutes: 130,
      routingSource: "estimate",
      attractionsStatus: "fallback",
      source: "live",
    });
    expect(response.warnings).toContain(
      "Для части направлений дорожный маршрут недоступен: расстояние и время в пути оценены приблизительно.",
    );
    expect(response.warnings).toContain(
      "Для части направлений проверенные места недоступны: показаны общие идеи для поездки, а не реальные достопримечательности.",
    );
    expect(response.destinations[0].scoreBreakdown.total).toBe(response.destinations[0].score);
    expect(response.destinations[0].scoreBreakdown).toMatchObject({
      weather: expect.any(Number),
      travel: expect.any(Number),
      attractions: 0,
      preference: expect.any(Number),
      weights: { weather: 0.45, travel: 0.25, attractions: 0.15, preference: 0.15 },
    });
    expect(response.destinations[0].explanation.reasons).toHaveLength(2);
    expect(response.destinations[0].explanation.drawback).toBeTruthy();
    expect(providers.weather.getForecast).toHaveBeenCalledWith(
      expect.objectContaining({ id: "kolomna" }),
      request.dates,
    );
  });

  it("keeps successful forecasts when another weather request fails", async () => {
    const candidates = [
      {
        id: "success",
        name: "Успешный город",
        latitude: 55.1,
        longitude: 38.1,
        distanceKm: 80,
        source: "live" as const,
      },
      {
        id: "failure",
        name: "Город со сбоем",
        latitude: 55.2,
        longitude: 38.2,
        distanceKm: 90,
        source: "live" as const,
      },
    ];
    const providers: RecommendationProviders = {
      candidates: { find: vi.fn().mockResolvedValue(candidates) },
      weather: {
        getForecast: vi.fn().mockImplementation((candidate: { id: string }) =>
          candidate.id === "failure"
            ? Promise.reject(new Error("weather unavailable"))
            : Promise.resolve({
                timezone: "Europe/Moscow",
                days: [
                  {
                    date: "2026-07-18",
                    minTemperature: 16,
                    maxTemperature: 24,
                    rainProbability: 10,
                    precipitation: 0,
                    windSpeed: 8,
                    weatherCode: 1,
                    description: "Преимущественно ясно",
                  },
                ],
              }),
        ),
      },
      attractions: { findAttractions: vi.fn().mockResolvedValue({ items: [], status: "live" }) },
      routing: {
        estimate: vi.fn().mockImplementation((_origin, candidate) =>
          Promise.resolve({
            distanceKm: candidate.distanceKm,
            durationMinutes: 90,
            source: "estimate" as const,
          }),
        ),
      },
    };

    const measured = vi.fn();
    const response = await searchDestinations(request, providers, measured);

    expect(response.destinations.map((item) => item.id)).toEqual(["success"]);
    expect(measured).toHaveBeenCalledWith(expect.objectContaining({
      candidatesFound: 2,
      candidatesDisplayed: 1,
      providerFailureCount: expect.any(Number),
      weatherAvailable: true,
    }));
  });

  it("keeps provider fan-out bounded for an oversized candidate response", async () => {
    const candidates = Array.from({ length: 100 }, (_, index) => ({ id: String(index), name: `City ${index}`, latitude: 55 + index / 1000, longitude: 38, distanceKm: 50 + index, source: "live" as const }));
    const weather = vi.fn().mockResolvedValue({ timezone: "UTC", days: [{ date: "2026-07-18", minTemperature: 15, maxTemperature: 23, rainProbability: 5, precipitation: 0, windSpeed: 5, weatherCode: 1, description: "Clear" }] });
    const attractions = vi.fn().mockResolvedValue({ items: [], status: "live" });
    const routing = vi.fn().mockImplementation((_origin, candidate) => Promise.resolve({ distanceKm: candidate.distanceKm, durationMinutes: 60, source: "routing-provider" as const }));
    await searchDestinations(request, { candidates: { find: vi.fn().mockResolvedValue(candidates) }, weather: { getForecast: weather }, attractions: { findAttractions: attractions }, routing: { estimate: routing } });
    expect(weather).toHaveBeenCalledTimes(28);
    expect(attractions).toHaveBeenCalledTimes(8);
    expect(routing).toHaveBeenCalledTimes(8);
  });
});
