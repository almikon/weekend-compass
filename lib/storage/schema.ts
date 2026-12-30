import { sql } from "drizzle-orm";
import type { Catalog } from "../catalog/schema";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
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
  "favorite_saved", "favorite_removed", "search_repeated",
]);
export const searchActionKind = pgEnum("search_action_kind", ["destination_opened", "destination_selected", "route_opened"]);
export const feedbackValue = pgEnum("feedback_value", ["helpful", "not_helpful"]);
export const feedbackReason = pgEnum("feedback_reason", ["relevant", "weather", "distance", "places", "other"]);
export const transport = pgEnum("transport", ["car", "public_transport", "any"]);

export const catalogSnapshot = pgTable("catalog_snapshot", {
  id: smallint("id").primaryKey().default(1),
  digest: text("digest").notNull(),
  data: jsonb("data").$type<Catalog>().notNull(),
  importedAt: timestamp("imported_at", { withTimezone: true }).defaultNow().notNull(),
}, table => [check("catalog_singleton", sql`${table.id} = 1`)]);

export const users = pgTable("users", {
  id: varchar("id", { length: 128 }).primaryKey(),
  name: varchar("name", { length: 200 }).notNull().default("Путешественник"),
  email: varchar("email", { length: 320 }).notNull(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("users_email_uq").on(table.email)]);

export const authSessions = pgTable("auth_sessions", {
  id: varchar("id", { length: 128 }).primaryKey(),
  token: varchar("token", { length: 255 }).notNull(),
  userId: varchar("user_id", { length: 128 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: varchar("ip_address", { length: 64 }),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("auth_sessions_token_uq").on(table.token), index("auth_sessions_user_idx").on(table.userId)]);

export const authAccounts = pgTable("auth_accounts", {
  id: varchar("id", { length: 128 }).primaryKey(),
  accountId: varchar("account_id", { length: 255 }).notNull(),
  providerId: varchar("provider_id", { length: 64 }).notNull(),
  userId: varchar("user_id", { length: 128 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [uniqueIndex("auth_accounts_provider_uq").on(table.providerId, table.accountId), index("auth_accounts_user_idx").on(table.userId)]);

export const authVerifications = pgTable("auth_verifications", {
  id: varchar("id", { length: 128 }).primaryKey(),
  identifier: varchar("identifier", { length: 320 }).notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("auth_verifications_identifier_idx").on(table.identifier)]);

export const authPasskeys = pgTable("auth_passkeys", {
  id: varchar("id", { length: 128 }).primaryKey(),
  name: varchar("name", { length: 200 }),
  publicKey: text("public_key").notNull(),
  userId: varchar("user_id", { length: 128 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  credentialID: text("credential_id").notNull(),
  counter: integer("counter").notNull(),
  deviceType: varchar("device_type", { length: 32 }).notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  aaguid: varchar("aaguid", { length: 64 }),
}, (table) => [index("auth_passkeys_user_idx").on(table.userId), uniqueIndex("auth_passkeys_credential_uq").on(table.credentialID)]);

export const authTwoFactors = pgTable("auth_two_factors", {
  id: varchar("id", { length: 128 }).primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: varchar("user_id", { length: 128 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  verified: boolean("verified").default(true),
  failedVerificationCount: integer("failed_verification_count").default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
}, (table) => [index("auth_two_factors_secret_idx").on(table.secret), uniqueIndex("auth_two_factors_user_uq").on(table.userId)]);

export const userPreferences = pgTable("user_preferences", {
  userId: varchar("user_id", { length: 128 }).primaryKey().references(() => users.id, { onDelete: "cascade" }),
  transport: transport("transport").notNull().default("any"),
  maxTravelMinutes: integer("max_travel_minutes").notNull().default(180),
  maxDistanceKm: integer("max_distance_km").notNull().default(150),
  activities: jsonb("activities").$type<Array<"nature" | "city" | "culture">>().notNull().default(["nature"]),
  minimumTemperature: smallint("minimum_temperature").notNull().default(14),
  maximumRainProbability: smallint("maximum_rain_probability").notNull().default(35),
  maximumWindSpeed: smallint("maximum_wind_speed").notNull().default(35),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  check("user_preferences_travel_minutes_check", sql`${table.maxTravelMinutes} between 15 and 1440`),
  check("user_preferences_distance_check", sql`${table.maxDistanceKm} between 30 and 500`),
  check("user_preferences_temperature_check", sql`${table.minimumTemperature} between -20 and 40`),
  check("user_preferences_rain_check", sql`${table.maximumRainProbability} between 0 and 100`),
  check("user_preferences_wind_check", sql`${table.maximumWindSpeed} between 0 and 100`),
]);

export const searches = pgTable("searches", {
  searchId: uuid("search_id").primaryKey(),
  anonymousSessionId: uuid("anonymous_session_id").notNull(),
  userId: varchar("user_id", { length: 128 }).references(() => users.id, { onDelete: "set null" }),
  status: searchStatus("status").notNull().default("started"),
  activity: activity("activity"),
  radiusBand: varchar("radius_band", { length: 16 }),
  tripLengthBand: varchar("trip_length_band", { length: 8 }),
  selectedDestinationId: varchar("selected_destination_id", { length: 120 }),
  requestSchemaVersion: smallint("request_schema_version"),
  requestSnapshot: jsonb("request_snapshot"),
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
  snapshot: jsonb("snapshot"),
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

export const favoriteDestinations = pgTable("favorite_destinations", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: varchar("user_id", { length: 128 }).notNull().references(() => users.id, { onDelete: "cascade" }),
  destinationId: varchar("destination_id", { length: 120 }).notNull(),
  destinationSnapshot: jsonb("destination_snapshot").notNull(),
  sourceSearchId: uuid("source_search_id"),
  sourceGeneratedAt: timestamp("source_generated_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("favorite_destinations_user_destination_uq").on(table.userId, table.destinationId),
  index("favorite_destinations_user_created_idx").on(table.userId, table.createdAt),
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
