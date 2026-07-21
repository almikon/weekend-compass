import { z } from "zod";

export const ANALYTICS_SCHEMA_VERSION = 2 as const;

const common = {
  eventId: z.string().uuid(),
  schemaVersion: z.literal(ANALYTICS_SCHEMA_VERSION),
  occurredAt: z.string().datetime({ offset: true }),
  anonymousSessionId: z.string().uuid(),
  searchId: z.string().uuid(),
  requestId: z.string().min(1).max(100).optional(),
};

const count = z.number().int().nonnegative().max(10_000);
const duration = z.number().int().nonnegative().max(3_600_000);
const destinationId = z.string().trim().min(1).max(120);

const searchStarted = z.object({
  ...common,
  eventName: z.literal("search_started"),
  radiusBand: z.enum(["30-99", "100-249", "250-500"]),
  tripLengthBand: z.enum(["1", "2", "3"]),
}).strict();

const searchOutcomeFields = {
  ...common,
  durationMs: duration,
  candidatesFound: count,
  candidatesDisplayed: count,
  providerSuccessCount: count,
  providerFailureCount: count,
  fallbackCount: count,
  fallbackKind: z.enum(["candidates", "routing", "places", "mixed"]).optional(),
  routingAvailable: z.boolean(),
  placesAvailable: z.boolean(),
  weatherAvailable: z.boolean(),
};

const searchCompleted = z.object({ ...searchOutcomeFields, eventName: z.literal("search_completed") }).strict();
const searchEmpty = z.object({ ...searchOutcomeFields, eventName: z.literal("search_empty") }).strict();
const searchFailed = z.object({
  ...common,
  eventName: z.literal("search_failed"),
  durationMs: duration,
  failureStage: z.enum(["validation", "candidates", "recommendation", "unknown"]),
}).strict();

const destinationOpened = z.object({ ...common, eventName: z.literal("destination_opened"), destinationId }).strict();
const destinationSelected = z.object({ ...common, eventName: z.literal("destination_selected"), destinationId }).strict();
const routeOpened = z.object({ ...common, eventName: z.literal("route_opened"), destinationId }).strict();
const feedbackSubmitted = z.object({
  ...common,
  eventName: z.literal("recommendation_feedback_submitted"),
  feedbackValue: z.enum(["helpful", "not_helpful"]),
  feedbackReason: z.enum(["relevant", "weather", "distance", "places", "other"]).optional(),
}).strict();
const favoriteSaved = z.object({ ...common, eventName: z.literal("favorite_saved"), destinationId }).strict();
const favoriteRemoved = z.object({ ...common, eventName: z.literal("favorite_removed"), destinationId }).strict();
const searchRepeated = z.object({ ...common, eventName: z.literal("search_repeated") }).strict();

export const clientAnalyticsEventSchema = z.discriminatedUnion("eventName", [
  destinationOpened,
  destinationSelected,
  routeOpened,
  feedbackSubmitted,
  favoriteSaved,
  favoriteRemoved,
  searchRepeated,
]);

export const analyticsEventSchema = z.discriminatedUnion("eventName", [
  searchStarted,
  searchCompleted,
  searchEmpty,
  searchFailed,
  destinationOpened,
  destinationSelected,
  routeOpened,
  feedbackSubmitted,
  favoriteSaved,
  favoriteRemoved,
  searchRepeated,
]);

export type AnalyticsEvent = z.infer<typeof analyticsEventSchema>;
export type ClientAnalyticsEvent = z.infer<typeof clientAnalyticsEventSchema>;

export function radiusBand(radiusKm: number): "30-99" | "100-249" | "250-500" {
  return radiusKm < 100 ? "30-99" : radiusKm < 250 ? "100-249" : "250-500";
}
