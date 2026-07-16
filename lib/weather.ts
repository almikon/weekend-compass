import type { DailyWeather, SearchRequest } from "./types";
import { calculateDayWeatherScore, calculateWeatherScore } from "./ranking-service";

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

export function describeWeather(code: number | null): string {
  if (code === null) return "Прогноз недоступен";
  return weatherDescriptions[code] ?? "Переменная погода";
}

export function scoreDay(day: DailyWeather, request: SearchRequest): number {
  return calculateDayWeatherScore(day, request);
}

export function scoreWeather(days: DailyWeather[], request: SearchRequest): number {
  return calculateWeatherScore(days, request);
}
