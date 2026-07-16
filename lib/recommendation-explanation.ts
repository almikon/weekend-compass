import type { Destination, RecommendationExplanation } from "./types";

type ExplanationSource = Pick<
  Destination,
  | "weather"
  | "distanceKm"
  | "estimatedDriveMinutes"
  | "scoreBreakdown"
  | "attractions"
>;

const LABELS = {
  weather: "Подходящая погода",
  travel: "Удобная дорога",
  attractions: "Много интересных мест",
  preference: "Соответствует вашим предпочтениям",
} as const;

export function createRecommendationExplanation(source: ExplanationSource): RecommendationExplanation {
  const components = (Object.keys(LABELS) as Array<keyof typeof LABELS>).map((key) => ({
    key,
    score: source.scoreBreakdown[key],
    label: LABELS[key],
  }));
  const ranked = [...components].sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const weakest = [...components].sort((a, b) => a.score - b.score || a.key.localeCompare(b.key))[0];

  const rainValues = source.weather.flatMap((day) =>
    day.rainProbability === null ? [] : [day.rainProbability],
  );
  const temperatureValues = source.weather.flatMap((day) =>
    day.maxTemperature === null ? [] : [day.maxTemperature],
  );
  const rain = rainValues.length ? Math.max(...rainValues) : null;
  const maxTemp = temperatureValues.length ? Math.max(...temperatureValues) : null;
  const weatherText =
    rain === null || maxTemp === null
      ? "Часть прогноза недоступна"
      : `${rain <= 20 ? "Сухая погода" : rain <= 45 ? "Небольшой риск дождя" : "Возможны осадки"}, до ${maxTemp > 0 ? "+" : ""}${maxTemp} °C`;

  return {
    summary: `${weatherText}, ${Math.round(source.distanceKm)} км от вас. Итог: ${source.scoreBreakdown.total}/100.`,
    reasons: ranked.slice(0, 2).map((item) => `${item.label}: ${Math.round(item.score)}/100`),
    drawback:
      weakest.key === "travel"
        ? `Главный компромисс — дорога: около ${Math.round(source.estimatedDriveMinutes)} мин.`
        : weakest.key === "attractions"
          ? `Главный компромисс — выбор мест: найдено ${source.attractions.length}.`
          : `Главный компромисс — ${weakest.label.toLowerCase()}: ${Math.round(weakest.score)}/100.`,
  };
}
