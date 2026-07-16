import type { RecommendationProviders } from "./provider-ports";
import { attractionsProvider, candidateProvider, routingProvider, weatherProvider } from "./providers";
import { createRecommendationExplanation } from "./recommendation-explanation";
import {
  calculateAttractionsScore,
  calculateDestinationScore,
  calculatePreferenceScore,
  calculateTravelScore,
  calculateWeatherScore,
} from "./ranking-service";
import type { Destination, SearchRequest, SearchResponse } from "./types";
import { createFallbackRouteEstimate } from "./routing-service";

const defaultProviders: RecommendationProviders = {
  candidates: candidateProvider,
  weather: weatherProvider,
  attractions: attractionsProvider,
  routing: routingProvider,
};

export async function searchDestinations(
  request: SearchRequest,
  providers: RecommendationProviders = defaultProviders,
): Promise<SearchResponse> {
  const warnings: string[] = [];
  const candidates = await providers.candidates.find(request.origin, request.radiusKm);
  if (!candidates.length) {
    return { destinations: [], generatedAt: new Date().toISOString(), warnings: ["В заданном радиусе не найдено подходящих городов."] };
  }
  if (candidates.some((item) => item.source === "fallback")) {
    warnings.push("Сервис OpenStreetMap временно недоступен: использован встроенный список тестовых направлений.");
  }

  const weatherSettled = await Promise.allSettled(
    candidates.slice(0, 28).map(async (candidate) => ({
      candidate,
      weather: (await providers.weather.getForecast(candidate, request.dates)).days,
    })),
  );

  const scored = weatherSettled
    .filter((result): result is PromiseFulfilledResult<Awaited<(typeof weatherSettled)[number] extends PromiseSettledResult<infer T> ? T : never>> => result.status === "fulfilled")
    .map(({ value }) => {
      const weatherScore = calculateWeatherScore(value.weather, request);
      const estimatedRoute = createFallbackRouteEstimate(value.candidate);
      const tScore = calculateTravelScore(
        estimatedRoute,
        request.radiusKm,
      );
      const preliminaryScore = Math.round(weatherScore * 0.65 + tScore * 0.35);
      return { ...value, weatherScore, travelScore: tScore, preliminaryScore };
    })
    .filter((item) => item.weather.length)
    .sort((a, b) => b.preliminaryScore - a.preliminaryScore)
    .slice(0, 8);

  if (!scored.length) {
    warnings.push("Не удалось получить прогноз для найденных направлений.");
  }

  const destinations = await Promise.all(
    scored.map(async (item): Promise<Destination> => {
      const [attractionResult, route] = await Promise.all([
        providers.attractions.findAttractions(item.candidate, request.activity),
        providers.routing.estimate(request.origin, item.candidate),
      ]);
      const attractions = attractionResult.items;
      const scoringAttractions = attractionResult.status === "fallback" ? [] : attractions;
      const travelScore = calculateTravelScore(route, request.radiusKm);
      const attractionsScore = calculateAttractionsScore(scoringAttractions, request.activity);
      const preferenceScore = calculatePreferenceScore(item.weather, scoringAttractions, request);
      const scoreBreakdown = calculateDestinationScore({
        weather: item.weatherScore,
        travel: travelScore,
        attractions: attractionsScore,
        preference: preferenceScore,
      });
      const baseDestination = {
        id: item.candidate.id,
        name: item.candidate.name,
        country: item.candidate.country,
        coordinates: { latitude: item.candidate.latitude, longitude: item.candidate.longitude },
        distanceKm: Math.round(route.distanceKm),
        estimatedDriveMinutes: route.durationMinutes,
        routingSource: route.source,
        routeGeometry: route.geometry,
        score: scoreBreakdown.total,
        weatherScore: item.weatherScore,
        attractionsScore,
        travelScore,
        preferenceScore,
        scoreBreakdown,
        weather: item.weather,
        attractions,
        attractionsStatus: attractionResult.status,
        source: item.candidate.source,
      };
      const explanation = createRecommendationExplanation(baseDestination);
      return { ...baseDestination, summary: explanation.summary, explanation } satisfies Destination;
    }),
  );

  return {
    destinations: destinations.sort((a, b) => b.score - a.score),
    generatedAt: new Date().toISOString(),
    warnings: [
      ...warnings,
      ...(destinations.some((destination) => destination.routingSource === "estimate")
        ? ["Для части направлений дорожный маршрут недоступен: расстояние и время в пути оценены приблизительно."]
        : []),
      ...(destinations.some((destination) => destination.attractionsStatus === "partial")
        ? ["Для части направлений OpenTripMap вернул неполные данные о местах."]
        : []),
      ...(destinations.some((destination) => destination.attractionsStatus === "fallback")
        ? ["Для части направлений проверенные места недоступны: показаны общие идеи для поездки, а не реальные достопримечательности."]
        : []),
    ],
  };
}
