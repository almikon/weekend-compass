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
import { withSpan } from "./observability";

export interface SearchMeasurement {
  candidatesFound: number;
  candidatesDisplayed: number;
  providerSuccessCount: number;
  providerFailureCount: number;
  fallbackCount: number;
  fallbackKind?: "candidates" | "routing" | "places" | "mixed";
  routingAvailable: boolean;
  placesAvailable: boolean;
  weatherAvailable: boolean;
}

const defaultProviders: RecommendationProviders = {
  candidates: candidateProvider,
  weather: weatherProvider,
  attractions: attractionsProvider,
  routing: routingProvider,
};

export async function searchDestinations(
  request: SearchRequest,
  providers: RecommendationProviders = defaultProviders,
  onMeasured?: (measurement: SearchMeasurement) => void,
): Promise<SearchResponse> {
  const warnings: string[] = [];
  const candidates = await withSpan("search.candidates", { provider: "overpass" }, () => providers.candidates.find(request.origin, request.radiusKm));
  if (!candidates.length) {
    onMeasured?.({ candidatesFound: 0, candidatesDisplayed: 0, providerSuccessCount: 1, providerFailureCount: 0, fallbackCount: 0, routingAvailable: false, placesAvailable: false, weatherAvailable: false });
    return { searchId: request.searchId, destinations: [], generatedAt: new Date().toISOString(), warnings: ["В заданном радиусе не найдено подходящих городов."] };
  }
  if (candidates.some((item) => item.source === "fallback")) {
    warnings.push("Сервис OpenStreetMap временно недоступен: использован встроенный список тестовых направлений.");
  }

  const weatherSettled = await Promise.allSettled(
    candidates.slice(0, 28).map(async (candidate) => ({
      candidate,
      weather: (await withSpan("search.weather", { provider: "open-meteo" }, () => providers.weather.getForecast(candidate, request.dates))).days,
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
        withSpan("search.attractions", { provider: "opentripmap" }, () => providers.attractions.findAttractions(item.candidate, request.activity)),
        withSpan("search.routing", { provider: "osrm" }, () => providers.routing.estimate(request.origin, item.candidate)),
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

  const maxTravelMinutes = request.maxTravelMinutes;
  const filteredDestinations = maxTravelMinutes
    ? destinations.filter((destination) => destination.estimatedDriveMinutes <= maxTravelMinutes)
    : destinations;
  if (destinations.length && !filteredDestinations.length) warnings.push("Все найденные направления превышают выбранное максимальное время в пути.");
  if (request.transport === "public_transport") warnings.push("Маршруты общественного транспорта пока недоступны: ограничение времени проверено по дорожному маршруту.");
  const weatherFailures = weatherSettled.filter((result) => result.status === "rejected").length;
  const candidateFallback = candidates.some((candidate) => candidate.source === "fallback");
  const routingFallbacks = destinations.filter((destination) => destination.routingSource === "estimate").length;
  const placesFallbacks = destinations.filter((destination) => destination.attractionsStatus !== "live").length;
  const fallbackKinds = [candidateFallback, routingFallbacks > 0, placesFallbacks > 0].filter(Boolean).length;
  onMeasured?.({
    candidatesFound: candidates.length,
    candidatesDisplayed: filteredDestinations.length,
    providerSuccessCount: 1 + (weatherSettled.length - weatherFailures) + destinations.filter((destination) => destination.routingSource === "routing-provider").length + destinations.filter((destination) => destination.attractionsStatus === "live").length,
    providerFailureCount: weatherFailures + routingFallbacks + placesFallbacks + (candidateFallback ? 1 : 0),
    fallbackCount: routingFallbacks + placesFallbacks + (candidateFallback ? 1 : 0),
    fallbackKind: fallbackKinds > 1 ? "mixed" : candidateFallback ? "candidates" : routingFallbacks ? "routing" : placesFallbacks ? "places" : undefined,
    routingAvailable: filteredDestinations.some((destination) => destination.routingSource === "routing-provider"),
    placesAvailable: filteredDestinations.some((destination) => destination.attractionsStatus === "live"),
    weatherAvailable: scored.length > 0,
  });

  return {
    searchId: request.searchId,
    destinations: filteredDestinations.sort((a, b) => b.score - a.score),
    generatedAt: new Date().toISOString(),
    warnings: [
      ...warnings,
      ...(destinations.some((destination) => destination.routingSource === "estimate")
        ? ["Для части направлений дорожный маршрут недоступен: расстояние и время в пути оценены приблизительно."]
        : []),
      ...(destinations.some((destination) => destination.attractionsStatus === "partial")
        ? ["Для части направлений внешние источники вернули неполные данные о местах."]
        : []),
      ...(destinations.some((destination) => destination.attractionsStatus === "fallback")
        ? ["Для части направлений проверенные места недоступны: показаны общие идеи для поездки, а не реальные достопримечательности."]
        : []),
    ],
  };
}
