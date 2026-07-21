import { z } from "zod";
import { InputValidationError } from "./errors";
import type { SearchRequest } from "./types";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const FORECAST_DAYS = 16;

function isoDateAtUtcOffset(date: Date, offsetDays: number): string {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  copy.setUTCDate(copy.getUTCDate() + offsetDays);
  return copy.toISOString().slice(0, 10);
}

export function createSearchRequestSchema(now = new Date()) {
  const earliestDate = isoDateAtUtcOffset(now, 0);
  const latestDate = isoDateAtUtcOffset(now, FORECAST_DAYS - 1);

  return z
    .object({
      searchId: z.string().uuid(),
      anonymousSessionId: z.string().uuid(),
      origin: z.object({
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
      }).strict(),
      originName: z.string().trim().min(1).max(200).optional(),
      radiusKm: z.number().finite().min(30).max(500),
      maxTravelMinutes: z.number().int().min(15).max(1440).optional(),
      transport: z.enum(["car", "public_transport", "any"]).optional(),
      dates: z.array(z.string().regex(DATE_PATTERN)).min(1).max(3),
      activity: z.enum(["nature", "city", "culture"]),
      weatherPreferences: z.object({
        minimumTemperature: z.number().finite().min(-20).max(40),
        maximumRainProbability: z.number().finite().min(0).max(100),
        maximumWindSpeed: z.number().finite().min(0).max(100),
      }).strict(),
    })
    .strict()
    .superRefine((value, context) => {
      if (new Set(value.dates).size !== value.dates.length) {
        context.addIssue({
          code: "custom",
          path: ["dates"],
          message: "Даты поездки не должны повторяться",
        });
      }

      if (value.dates.some((date) => date < earliestDate)) {
        context.addIssue({ code: "custom", path: ["dates"], message: "Дата поездки уже прошла" });
      }

      if (value.dates.some((date) => date > latestDate)) {
        context.addIssue({
          code: "custom",
          path: ["dates"],
          message: "Для выбранной даты прогноз пока недоступен",
        });
      }

      if (value.dates.some((date, index) => index > 0 && date < value.dates[index - 1])) {
        context.addIssue({
          code: "custom",
          path: ["dates"],
          message: "Даты поездки должны идти по порядку",
        });
      }
    });
}

export function parseSearchRequest(input: unknown, now = new Date()): SearchRequest {
  const result = createSearchRequestSchema(now).safeParse(input);
  if (!result.success) {
    throw new InputValidationError("Некорректные параметры поиска", result.error.issues, {
      cause: result.error,
    });
  }
  return result.data;
}
