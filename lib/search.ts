import { estimateDriveMinutes } from "./geo";
import { fetchAttractions, fetchWeather, findCandidateCities } from "./providers";
import { scoreWeather } from "./weather";
import type { Destination, SearchRequest, SearchResponse } from "./types";

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function travelScore(distanceKm: number, radiusKm: number): number {
  const ratio = distanceKm / radiusKm;
  return Math.round(clamp(110 - ratio * 65));
}

function buildSummary(destination: Pick<Destination, "weather" | "distanceKm" | "weatherScore">): string {
  const rain = Math.max(...destination.weather.map((day) => day.rainProbability), 0);
  const maxTemp = Math.max(...destination.weather.map((day) => day.maxTemperature), 0);
  const condition = rain <= 20 ? "Сухая погода" : rain <= 45 ? "Небольшой риск дождя" : "Возможны осадки";
  return `${condition}, до +${maxTemp} °C, ${Math.round(destination.distanceKm)} км от вас. Погода: ${destination.weatherScore}/100.`;
}

export async function searchDestinations(request: SearchRequest): Promise<SearchResponse> {
  const warnings: string[] = [];
  const candidates = await findCandidateCities(request.origin, request.radiusKm);
  if (!candidates.length) {
    return { destinations: [], generatedAt: new Date().toISOString(), warnings: ["В заданном радиусе не найдено подходящих городов."] };
  }
  if (candidates.some((item) => item.source === "fallback")) {
    warnings.push("Сервис OpenStreetMap временно недоступен: использован встроенный список тестовых направлений.");
  }

  const weatherSettled = await Promise.allSettled(
    candidates.slice(0, 28).map(async (candidate) => ({ candidate, weather: await fetchWeather(candidate, request.dates) })),
  );

  const scored = weatherSettled
    .filter((result): result is PromiseFulfilledResult<Awaited<(typeof weatherSettled)[number] extends PromiseSettledResult<infer T> ? T : never>> => result.status === "fulfilled")
    .map(({ value }) => {
      const weatherScore = scoreWeather(value.weather, request);
      const tScore = travelScore(value.candidate.distanceKm, request.radiusKm);
      const preliminaryScore = Math.round(weatherScore * 0.7 + tScore * 0.3);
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
      const attractions = await fetchAttractions(item.candidate);
      const attractionsScore = Math.round(clamp(50 + attractions.length * 9));
      const score = Math.round(item.weatherScore * 0.55 + attractionsScore * 0.2 + item.travelScore * 0.25);
      const destination: Destination = {
        id: item.candidate.id,
        name: item.candidate.name,
        country: item.candidate.country,
        coordinates: { latitude: item.candidate.latitude, longitude: item.candidate.longitude },
        distanceKm: Math.round(item.candidate.distanceKm),
        estimatedDriveMinutes: estimateDriveMinutes(item.candidate.distanceKm),
        score,
        weatherScore: item.weatherScore,
        attractionsScore,
        travelScore: item.travelScore,
        summary: "",
        weather: item.weather,
        attractions,
        source: item.candidate.source,
      };
      destination.summary = buildSummary(destination);
      return destination;
    }),
  );

  return {
    destinations: destinations.sort((a, b) => b.score - a.score),
    generatedAt: new Date().toISOString(),
    warnings,
  };
}
