import type { NormalizedForecast } from "../types";

export type TripForecast = Pick<NormalizedForecast, "utcOffsetSeconds" | "hours" | "days">;
type Stop = { name: string; start: string; end: string; walkMinutes?: number; setting?: "indoor" | "outdoor" };

export function assessRain(date: string, stops: Stop[], forecast: TripForecast | null) {
  const day = forecast?.days.find(d => d.date === date);
  const weather = day ? [day.description, day.maxTemperature === null ? "" : `до ${day.maxTemperature} °C`]
    .filter(Boolean).join(", ") : null;
  const hours = new Map(forecast?.hours.map(h => [h.localTime, h]));
  const warnings: string[] = [];
  let missingHours = false;
  const at = (clock: string) => Date.parse(`${date}T${clock}:00Z`);
  // Open-Meteo reports precipitation and probability for the preceding hour.
  // Use UTC arithmetic on local clock labels, independent of the server timezone.
  function check(start: number, end: number, label: string) {
    const hour = 3600000;
    for (let t = Math.floor(start / hour) * hour; t < end; t += hour) {
      const key = new Date(t + hour).toISOString().slice(0, 16);
      const data = forecast?.utcOffsetSeconds === 10800 ? hours.get(key) : undefined;
      if (!data || (data.precipitation == null && data.rainProbability == null)) {
        missingHours = true;
        continue;
      }
      if ((data.precipitation ?? 0) > 0 || (data.rainProbability ?? 0) >= 50) {
        const clock = (ms: number) => new Date(ms).toISOString().slice(11, 16);
        warnings.push(`${clock(Math.max(t, start))}–${clock(Math.min(t + hour, end))} · ${label}`);
      }
    }
  }
  stops.forEach((stop, i) => {
    if (i && stop.walkMinutes) {
      const from = at(stops[i - 1].end);
      check(from, from + stop.walkMinutes * 60000, `переход к месту «${stop.name}»`);
    }
    if (stop.setting !== "indoor") check(at(stop.start), at(stop.end), stop.name);
  });
  return { weather, warnings, missingHours };
}
