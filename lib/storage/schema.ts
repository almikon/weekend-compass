import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const searchStatus = pgEnum("search_status", ["started", "completed", "empty", "failed"]);
export const activity = pgEnum("activity", ["nature", "city", "culture"]);
export const analyticsEventName = pgEnum("analytics_event_name", [
  "search_started", "search_completed", "search_empty", "search_failed",
  "destination_opened", "destination_selected", "route_opened", "recommendation_feedback_submitted",
]);
export const searchActionKind = pgEnum("search_action_kind", ["destination_opened", "destination_selected", "route_opened"]);
export const feedbackValue = pgEnum("feedback_value", ["helpful", "not_helpful"]);
export const feedbackReason = pgEnum("feedback_reason", ["relevant", "weather", "distance", "places", "other"]);

export const searches = pgTable("searches", {
  searchId: uuid("search_id").primaryKey(),
  anonymousSessionId: uuid("anonymous_session_id").notNull(),
  userId: varchar("user_id", { length: 128 }),
  status: searchStatus("status").notNull().default("started"),
  activity: activity("activity"),
  radiusBand: varchar("radius_band", { length: 16 }),
  tripLengthBand: varchar("trip_length_band", { length: 8 }),
  selectedDestinationId: varchar("selected_destination_id", { length: 120 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("searches_anonymous_history_idx").on(table.anonymousSessionId, table.createdAt),
  index("searches_user_history_idx").on(table.userId, table.createdAt),
  index("searches_retention_idx").on(table.expiresAt, table.searchId),
  check("searches_radius_band_check", sql`${table.radiusBand} is null or ${table.radiusBand} in ('30-99', '100-249', '250-500')`),
  check("searches_trip_length_band_check", sql`${table.tripLengthBand} is null or ${table.tripLengthBand} in ('1', '2', '3')`),
]);

export const searchResults = pgTable("search_results", {
  id: uuid("id").primaryKey().defaultRandom(),
  searchId: uuid("search_id").notNull().references(() => searches.searchId, { onDelete: "cascade" }),
  destinationId: varchar("destination_id", { length: 120 }).notNull(),
  rank: smallint("rank").notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  country: varchar("country", { length: 120 }),
  score: smallint("score").notNull(),
  distanceBand: varchar("distance_band", { length: 16 }).notNull(),
  routingSource: varchar("routing_source", { length: 32 }).notNull(),
  attractionsStatus: varchar("attractions_status", { length: 16 }).notNull(),
  weatherAvailable: boolean("weather_available").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("search_results_destination_uq").on(table.searchId, table.destinationId),
  uniqueIndex("search_results_rank_uq").on(table.searchId, table.rank),
  index("search_results_search_idx").on(table.searchId),
  check("search_results_rank_check", sql`${table.rank} > 0 and ${table.rank} <= 100`),
  check("search_results_score_check", sql`${table.score} >= 0 and ${table.score} <= 100`),
  check("search_results_distance_band_check", sql`${table.distanceBand} in ('0-49', '50-99', '100-249', '250-500', '500+')`),
  check("search_results_routing_source_check", sql`${table.routingSource} in ('estimate', 'routing-provider')`),
  check("search_results_attractions_status_check", sql`${table.attractionsStatus} in ('live', 'partial', 'fallback')`),
]);

export const analyticsEvents = pgTable("analytics_events", {
  eventId: uuid("event_id").primaryKey(),
  searchId: uuid("search_id").notNull().references(() => searches.searchId, { onDelete: "cascade" }),
  anonymousSessionId: uuid("anonymous_session_id").notNull(),
  eventName: analyticsEventName("event_name").notNull(),
  schemaVersion: smallint("schema_version").notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  requestId: varchar("request_id", { length: 100 }),
  destinationId: varchar("destination_id", { length: 120 }),
  durationMs: integer("duration_ms"),
  candidatesFound: integer("candidates_found"),
  candidatesDisplayed: integer("candidates_displayed"),
  providerSuccessCount: integer("provider_success_count"),
  providerFailureCount: integer("provider_failure_count"),
  fallbackCount: integer("fallback_count"),
  fallbackKind: varchar("fallback_kind", { length: 16 }),
  routingAvailable: boolean("routing_available"),
  placesAvailable: boolean("places_available"),
  weatherAvailable: boolean("weather_available"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("analytics_events_search_idx").on(table.searchId, table.occurredAt),
  index("analytics_events_retention_idx").on(table.occurredAt, table.eventId),
  index("analytics_events_name_time_idx").on(table.eventName, table.occurredAt),
  check("analytics_events_schema_version_check", sql`${table.schemaVersion} > 0`),
  check("analytics_events_fallback_kind_check", sql`${table.fallbackKind} is null or ${table.fallbackKind} in ('candidates', 'routing', 'places', 'mixed')`),
]);

export const searchActions = pgTable("search_actions", {
  eventId: uuid("event_id").primaryKey().references(() => analyticsEvents.eventId, { onDelete: "cascade" }),
  searchId: uuid("search_id").notNull().references(() => searches.searchId, { onDelete: "cascade" }),
  kind: searchActionKind("kind").notNull(),
  destinationId: varchar("destination_id", { length: 120 }).notNull(),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
}, (table) => [index("search_actions_search_idx").on(table.searchId, table.occurredAt)]);

export const recommendationFeedback = pgTable("recommendation_feedback", {
  eventId: uuid("event_id").primaryKey().references(() => analyticsEvents.eventId, { onDelete: "cascade" }),
  searchId: uuid("search_id").notNull().references(() => searches.searchId, { onDelete: "cascade" }),
  value: feedbackValue("value").notNull(),
  reason: feedbackReason("reason"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
}, (table) => [
  uniqueIndex("recommendation_feedback_search_uq").on(table.searchId),
  index("recommendation_feedback_time_idx").on(table.occurredAt),
]);
