import { DEFAULT_RANKING_CONFIG, validateRankingWeights, type RankingConfig } from "./ranking-config";
import type {
  Activity,
  Attraction,
  DailyWeather,
  RouteEstimate,
  ScoreBreakdown,
  SearchRequest,
} from "./types";

const ACTIVITY_KINDS: Record<Activity, string[]> = {
  nature: ["nature", "park", "garden", "forest", "water", "viewpoint", "natural"],
  city: ["architecture", "historic", "urban", "food", "shopping", "square"],
  culture: ["museum", "theatre", "theater", "gallery", "cultural", "heritage", "religion"],
};

export function clampScore(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function temperatureScore(day: DailyWeather, request: SearchRequest): number | null {
  if (day.minTemperature === null || day.maxTemperature === null) return null;
  const idealByActivity: Record<Activity, number> = { nature: 20, city: 19, culture: 18 };
  const mean = (day.minTemperature + day.maxTemperature) / 2;
  const comfort = 100 - Math.abs(mean - idealByActivity[request.activity]) * 7;
  const belowMinimum = Math.max(
    0,
    request.weatherPreferences.minimumTemperature - day.maxTemperature,
  );
  return clampScore(comfort - belowMinimum * 12);
}

function rainScore(day: DailyWeather, request: SearchRequest): number | null {
  if (day.rainProbability === null && day.precipitation === null) return null;
  const probability = day.rainProbability ?? 0;
  const precipitation = day.precipitation ?? 0;
  const preferencePenalty = Math.max(
    0,
    probability - request.weatherPreferences.maximumRainProbability,
  );
  return clampScore(
    100 - Math.max(0, probability - 5) * 1.1 - precipitation * 7 - preferencePenalty * 0.8,
  );
}

function windScore(day: DailyWeather, request: SearchRequest): number | null {
  if (day.windSpeed === null) return null;
  const comfortPenalty = Math.max(0, day.windSpeed - 10) * 2.6;
  const preferencePenalty = Math.max(
    0,
    day.windSpeed - request.weatherPreferences.maximumWindSpeed,
  );
  return clampScore(100 - comfortPenalty - preferencePenalty * 2);
}

function cloudScore(day: DailyWeather, activity: Activity): number | null {
  if (day.cloudCover === null && day.weatherCode === null) return null;
  const cloudCover = day.cloudCover ?? (day.weatherCode !== null && day.weatherCode <= 2 ? 20 : 70);
  const sensitivity: Record<Activity, number> = { nature: 0.75, city: 0.45, culture: 0.25 };
  const stormPenalty = day.weatherCode !== null && day.weatherCode >= 95 ? 35 : 0;
  return clampScore(100 - cloudCover * sensitivity[activity] - stormPenalty);
}

export function calculateDayWeatherScore(day: DailyWeather, request: SearchRequest): number {
  const components = [
    { value: temperatureScore(day, request), weight: 0.3 },
    { value: rainScore(day, request), weight: 0.35 },
    { value: windScore(day, request), weight: 0.15 },
    { value: cloudScore(day, request.activity), weight: 0.2 },
  ].filter((item): item is { value: number; weight: number } => item.value !== null);

  const availableWeight = components.reduce((sum, item) => sum + item.weight, 0);
  if (!availableWeight) return 0;
  return clampScore(
    components.reduce((sum, item) => sum + item.value * item.weight, 0) / availableWeight,
  );
}

export function calculateWeatherScore(days: DailyWeather[], request: SearchRequest): number {
  return Math.round(clampScore(average(days.map((day) => calculateDayWeatherScore(day, request)))));
}

export function calculateTravelScore(
  route: Pick<RouteEstimate, "distanceKm" | "durationMinutes">,
  radiusKm: number,
): number {
  if (radiusKm <= 0) return 0;
  const distanceScore = clampScore(100 - (route.distanceKm / radiusKm) * 55);
  const durationScore = clampScore(100 - Math.max(0, route.durationMinutes - 60) * 0.55);
  return Math.round(clampScore(distanceScore * 0.6 + durationScore * 0.4));
}

function attractionMatchesActivity(attraction: Attraction, activity: Activity): boolean {
  const kind = attraction.kind.toLowerCase();
  return ACTIVITY_KINDS[activity].some((keyword) => kind.includes(keyword));
}

export function calculateAttractionsScore(attractions: Attraction[], activity: Activity): number {
  if (!attractions.length) return 0;
  const quantityScore = Math.min(75, attractions.length * 18);
  const relevant = attractions.filter((item) => attractionMatchesActivity(item, activity)).length;
  const relevanceScore = (relevant / attractions.length) * 25;
  return Math.round(clampScore(quantityScore + relevanceScore));
}

export function calculatePreferenceScore(
  days: DailyWeather[],
  attractions: Attraction[],
  request: SearchRequest,
): number {
  const weatherMatches = days.flatMap((day) => {
    const matches: number[] = [];
    if (day.maxTemperature !== null) {
      matches.push(
        clampScore(100 - Math.max(0, request.weatherPreferences.minimumTemperature - day.maxTemperature) * 20),
      );
    }
    if (day.rainProbability !== null) {
      matches.push(
        clampScore(100 - Math.max(0, day.rainProbability - request.weatherPreferences.maximumRainProbability) * 3),
      );
    }
    if (day.windSpeed !== null) {
      matches.push(
        clampScore(100 - Math.max(0, day.windSpeed - request.weatherPreferences.maximumWindSpeed) * 5),
      );
    }
    return matches;
  });
  const weatherPreference = weatherMatches.length ? average(weatherMatches) : 0;
  const activityFit = attractions.length
    ? (attractions.filter((item) => attractionMatchesActivity(item, request.activity)).length /
        attractions.length) *
      100
    : 0;
  return Math.round(clampScore(weatherPreference * 0.65 + activityFit * 0.35));
}

export interface DestinationScoreInput {
  weather: number;
  travel: number;
  attractions: number;
  preference: number;
}

export function calculateDestinationScore(
  components: DestinationScoreInput,
  config: RankingConfig = DEFAULT_RANKING_CONFIG,
): ScoreBreakdown {
  const weights = validateRankingWeights(config.weights);
  const normalized = {
    weather: clampScore(components.weather),
    travel: clampScore(components.travel),
    attractions: clampScore(components.attractions),
    preference: clampScore(components.preference),
  };
  const weighted = {
    weather: normalized.weather * weights.weather,
    travel: normalized.travel * weights.travel,
    attractions: normalized.attractions * weights.attractions,
    preference: normalized.preference * weights.preference,
  };
  const total = Math.round(clampScore(Object.values(weighted).reduce((sum, value) => sum + value, 0)));

  return {
    ...normalized,
    weights: { ...weights },
    weighted: {
      weather: Number(weighted.weather.toFixed(2)),
      travel: Number(weighted.travel.toFixed(2)),
      attractions: Number(weighted.attractions.toFixed(2)),
      preference: Number(weighted.preference.toFixed(2)),
    },
    total,
  };
}
