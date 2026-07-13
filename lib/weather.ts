import type { Activity, DailyWeather, SearchRequest } from "./types";

const weatherDescriptions: Record<number, string> = {
  0: "Ясно",
  1: "Преимущественно ясно",
  2: "Переменная облачность",
  3: "Пасмурно",
  45: "Туман",
  48: "Изморозь",
  51: "Лёгкая морось",
  53: "Морось",
  55: "Сильная морось",
  61: "Небольшой дождь",
  63: "Дождь",
  65: "Сильный дождь",
  71: "Небольшой снег",
  73: "Снег",
  75: "Сильный снег",
  80: "Кратковременный дождь",
  81: "Ливни",
  82: "Сильные ливни",
  95: "Гроза",
  96: "Гроза с градом",
  99: "Сильная гроза с градом",
};

export function describeWeather(code: number): string {
  return weatherDescriptions[code] ?? "Переменная погода";
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.min(max, Math.max(min, value));
}

function temperatureScore(min: number, max: number, activity: Activity, preferredMin: number): number {
  const ideal = activity === "nature" ? 20 : activity === "city" ? 19 : 18;
  const mean = (min + max) / 2;
  const comfort = 100 - Math.abs(mean - ideal) * 7;
  const minimumPenalty = max < preferredMin ? (preferredMin - max) * 12 : 0;
  return clamp(comfort - minimumPenalty);
}

export function scoreDay(day: DailyWeather, request: SearchRequest): number {
  const temp = temperatureScore(
    day.minTemperature,
    day.maxTemperature,
    request.activity,
    request.weatherPreferences.minimumTemperature,
  );
  const rain = clamp(100 - Math.max(0, day.rainProbability - 5) * 1.25 - day.precipitation * 7);
  const wind = clamp(100 - Math.max(0, day.windSpeed - 10) * 3.2);
  const sky = day.weatherCode <= 2 ? 100 : day.weatherCode === 3 ? 72 : day.weatherCode >= 95 ? 20 : 52;

  const thresholdPenalty =
    Math.max(0, day.rainProbability - request.weatherPreferences.maximumRainProbability) * 0.8 +
    Math.max(0, day.windSpeed - request.weatherPreferences.maximumWindSpeed) * 2;

  return clamp(temp * 0.3 + rain * 0.4 + wind * 0.15 + sky * 0.15 - thresholdPenalty);
}

export function scoreWeather(days: DailyWeather[], request: SearchRequest): number {
  if (!days.length) return 0;
  return Math.round(days.reduce((sum, day) => sum + scoreDay(day, request), 0) / days.length);
}
