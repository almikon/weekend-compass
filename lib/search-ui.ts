import type { Activity, Destination, SearchRequest, SearchResponse, Transport } from "./types";
import { displayDate } from "./russian-date";

export const FORECAST_HORIZON_DAYS = 16;

export type SearchPhase = "initial" | "loading" | "success" | "partial" | "empty" | "error" | "fallback";
export type SortMode = "score" | "duration" | "distance";

export interface SearchFormValues {
  origin: SearchRequest["origin"] | null;
  originName: string;
  radiusKm: number;
  maxTravelMinutes: number;
  transport: Transport;
  dates: [string, string];
  activity: Activity;
  minimumTemperature: number;
  maximumRainProbability: number;
  maximumWindSpeed: number;
}

export type FormErrors = Partial<Record<"origin" | "radiusKm" | "maxTravelMinutes" | "startDate" | "endDate" | "minimumTemperature" | "maximumRainProbability" | "maximumWindSpeed", string>>;

function isoDateAtOffset(now: Date, offset: number) {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function validateSearchForm(values: SearchFormValues, now = new Date()): FormErrors {
  const errors: FormErrors = {};
  const earliest = isoDateAtOffset(now, 0);
  const latest = isoDateAtOffset(now, FORECAST_HORIZON_DAYS - 1);
  const [startDate, endDate] = values.dates;

  if (!values.origin) errors.origin = "Выберите город из подсказок или используйте геолокацию.";
  if (values.radiusKm < 30 || values.radiusKm > 500) errors.radiusKm = "Радиус должен быть от 30 до 500 км.";
  if (values.maxTravelMinutes < 15 || values.maxTravelMinutes > 1440) errors.maxTravelMinutes = "Время в пути должно быть от 15 минут до 24 часов.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < earliest || startDate > latest) {
    errors.startDate = `Выберите дату от ${displayDate(earliest)} до ${displayDate(latest)}.`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < earliest || endDate > latest) {
    errors.endDate = `Выберите дату от ${displayDate(earliest)} до ${displayDate(latest)}.`;
  } else if (startDate && endDate < startDate) {
    errors.endDate = "Дата окончания должна быть не раньше даты начала.";
  } else if (startDate === endDate) {
    errors.endDate = "Даты поездки не должны совпадать.";
  }
  if (values.minimumTemperature < -20 || values.minimumTemperature > 40) errors.minimumTemperature = "Температура должна быть от −20 до +40 °C.";
  if (values.maximumRainProbability < 0 || values.maximumRainProbability > 100) errors.maximumRainProbability = "Вероятность дождя должна быть от 0 до 100%.";
  if (values.maximumWindSpeed < 0 || values.maximumWindSpeed > 100) errors.maximumWindSpeed = "Скорость ветра должна быть от 0 до 100 км/ч.";
  return errors;
}

export function getSearchPhase(response: SearchResponse): Exclude<SearchPhase, "initial" | "loading" | "error"> {
  if (!response.destinations.length) return "empty";
  if (response.destinations.some((item) => item.source === "fallback")) return "fallback";
  if (response.warnings.length || response.destinations.some((item) => item.routingSource === "estimate" || item.attractionsStatus !== "live")) return "partial";
  return "success";
}

export interface ResultViewOptions {
  sort: SortMode;
  requireForecast: boolean;
  requireLiveRoute: boolean;
}

export function selectDestinations(destinations: Destination[], options: ResultViewOptions): Destination[] {
  const selected = destinations.filter((item) =>
    (!options.requireForecast || item.weather.some((day) => day.maxTemperature !== null)) &&
    (!options.requireLiveRoute || item.routingSource === "routing-provider"),
  );
  return [...selected].sort((a, b) => {
    if (options.sort === "duration") return a.estimatedDriveMinutes - b.estimatedDriveMinutes || b.score - a.score;
    if (options.sort === "distance") return a.distanceKm - b.distanceKm || b.score - a.score;
    return b.score - a.score || a.distanceKm - b.distanceKm;
  });
}
