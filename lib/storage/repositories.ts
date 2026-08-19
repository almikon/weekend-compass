import { and, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import type { AnalyticsEvent } from "../analytics-events";
import { calculateAnalyticsMetrics, type AnalyticsMetrics } from "../analytics-metrics";
import { radiusBand } from "../analytics-events";
import type { Destination, SearchRequest, SearchResponse } from "../types";
import type {
  AnalyticsEventRepository,
  RetentionCleanupOptions,
  RetentionCleanupResult,
  RetentionRepository,
  SearchRepository,
  ProfileRepository,
  UserDataExport,
  SavedTripsRepository,
  FavoriteItem,
  HistoryItem,
} from "./contracts";
import type { AppDatabase } from "./client";
import { analyticsEvents, authAccounts, authPasskeys, authSessions, favoriteDestinations, recommendationFeedback, searchActions, searchResults, searches, userPreferences, users } from "./schema";
import type { ProfilePreferences } from "../profile";
import { createSearchRequestSchema } from "../search-schema";

const DAY_MS = 24 * 60 * 60 * 1_000;

function retentionDays(): number {
  const value = Number(process.env.DATA_RETENTION_DAYS ?? 90);
  return Number.isInteger(value) && value >= 1 && value <= 3650 ? value : 90;
}

function expiresAt(base: Date): Date {
  return new Date(base.getTime() + retentionDays() * DAY_MS);
}

function distanceBand(distanceKm: number): "0-49" | "50-99" | "100-249" | "250-500" | "500+" {
  if (distanceKm < 50) return "0-49";
  if (distanceKm < 100) return "50-99";
  if (distanceKm < 250) return "100-249";
  if (distanceKm <= 500) return "250-500";
  return "500+";
}

function resultRow(searchId: string, destination: Destination, rank: number) {
  return {
    searchId,
    destinationId: destination.id,
    rank,
    name: destination.name,
    country: destination.country,
    score: destination.score,
    distanceBand: distanceBand(destination.distanceKm),
    routingSource: destination.routingSource,
    attractionsStatus: destination.attractionsStatus,
    weatherAvailable: destination.weather.length > 0,
    snapshot: destination,
  } as const;
}

export class DrizzleSearchRepository implements SearchRepository {
  constructor(private readonly db: AppDatabase) {}

  async saveCompletedSearch(request: SearchRequest, response: SearchResponse, ownerId?: string): Promise<void> {
    const completedAt = new Date(response.generatedAt);
    const status = response.destinations.length ? "completed" : "empty";
    await this.db.transaction(async (tx) => {
      const storedSearch = await tx.insert(searches).values({
        searchId: request.searchId,
        anonymousSessionId: request.anonymousSessionId,
        userId: ownerId,
        status,
        activity: request.activity,
        radiusBand: radiusBand(request.radiusKm),
        tripLengthBand: String(request.dates.length),
        requestSchemaVersion: 1,
        requestSnapshot: ownerId ? request : null,
        createdAt: completedAt,
        completedAt,
        expiresAt: expiresAt(completedAt),
      }).onConflictDoUpdate({
        target: searches.searchId,
        setWhere: and(
          eq(searches.anonymousSessionId, request.anonymousSessionId),
          ownerId ? or(isNull(searches.userId), eq(searches.userId, ownerId)) : isNull(searches.userId),
        ),
        set: {
          status,
          userId: ownerId,
          activity: request.activity,
          radiusBand: radiusBand(request.radiusKm),
          tripLengthBand: String(request.dates.length),
          requestSchemaVersion: 1,
          requestSnapshot: ownerId ? request : null,
          completedAt,
          expiresAt: expiresAt(completedAt),
        },
      }).returning({ searchId: searches.searchId });
      if (!storedSearch.length) throw new Error("Search ownership conflict");

      await tx.delete(searchResults).where(eq(searchResults.searchId, request.searchId));
      if (response.destinations.length) {
        await tx.insert(searchResults).values(response.destinations.map((destination, index) => resultRow(request.searchId, destination, index + 1)));
      }
    });
  }
}

function favoriteRow(row: typeof favoriteDestinations.$inferSelect): FavoriteItem {
  return {
    destinationId: row.destinationId,
    destination: row.destinationSnapshot as Destination,
    sourceSearchId: row.sourceSearchId,
    sourceGeneratedAt: row.sourceGeneratedAt.toISOString(),
    savedAt: row.createdAt.toISOString(),
    stale: true,
  };
}

export function refreshedRepeatRequest(snapshot: unknown, now = new Date()): SearchRequest | null {
  if (!snapshot || typeof snapshot !== "object") return null;
  const value = snapshot as Partial<SearchRequest>;
  if (!value.origin || typeof value.radiusKm !== "number" || !value.activity || !value.weatherPreferences) return null;
  const count = Array.isArray(value.dates) ? Math.min(3, Math.max(1, value.dates.length)) : 2;
  const start = new Date(now);
  start.setHours(12, 0, 0, 0);
  const daysUntilSaturday = (6 - start.getDay() + 7) % 7 || 7;
  start.setDate(start.getDate() + daysUntilSaturday);
  const dates = Array.from({ length: count }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const refreshed = createSearchRequestSchema(now).safeParse({
    ...value,
    searchId: crypto.randomUUID(),
    anonymousSessionId: crypto.randomUUID(),
    dates,
  });
  return refreshed.success ? refreshed.data : null;
}

export class DrizzleSavedTripsRepository implements SavedTripsRepository {
  constructor(private readonly db: AppDatabase) {}

  async addFavorite(ownerId: string, searchId: string, destinationId: string): Promise<FavoriteItem | null> {
    const [source] = await this.db.select({ snapshot: searchResults.snapshot, generatedAt: searches.completedAt })
      .from(searchResults).innerJoin(searches, eq(searchResults.searchId, searches.searchId))
      .where(and(eq(searches.userId, ownerId), eq(searches.searchId, searchId), eq(searchResults.destinationId, destinationId))).limit(1);
    if (!source?.snapshot || !source.generatedAt) return null;
    const [row] = await this.db.insert(favoriteDestinations).values({
      userId: ownerId, destinationId, destinationSnapshot: source.snapshot,
      sourceSearchId: searchId, sourceGeneratedAt: source.generatedAt,
    }).onConflictDoUpdate({
      target: [favoriteDestinations.userId, favoriteDestinations.destinationId],
      set: { destinationSnapshot: source.snapshot, sourceSearchId: searchId, sourceGeneratedAt: source.generatedAt, updatedAt: new Date() },
    }).returning();
    return favoriteRow(row);
  }

  async removeFavorite(ownerId: string, destinationId: string): Promise<boolean> {
    const rows = await this.db.delete(favoriteDestinations).where(and(eq(favoriteDestinations.userId, ownerId), eq(favoriteDestinations.destinationId, destinationId))).returning({ id: favoriteDestinations.id });
    return rows.length > 0;
  }

  async listFavorites(ownerId: string): Promise<FavoriteItem[]> {
    const rows = await this.db.select().from(favoriteDestinations).where(eq(favoriteDestinations.userId, ownerId)).orderBy(desc(favoriteDestinations.updatedAt)).limit(200);
    return rows.map(favoriteRow);
  }

  async listHistory(ownerId: string, cursor?: string, limit = 20): Promise<{ items: HistoryItem[]; nextCursor: string | null }> {
    const pageSize = Number.isInteger(limit) ? Math.min(50, Math.max(1, limit)) : 20;
    const [cursorTimestamp, cursorId] = cursor?.split("|") ?? [];
    const cursorDate = cursorTimestamp ? new Date(cursorTimestamp) : null;
    const cursorFilter = cursorDate && !Number.isNaN(cursorDate.getTime())
      ? cursorId
        ? or(lt(searches.createdAt, cursorDate), and(eq(searches.createdAt, cursorDate), lt(searches.searchId, cursorId)))
        : lt(searches.createdAt, cursorDate)
      : null;
    const predicate = cursorFilter
      ? and(eq(searches.userId, ownerId), cursorFilter)
      : eq(searches.userId, ownerId);
    const rows = await this.db.select().from(searches).where(predicate).orderBy(desc(searches.createdAt), desc(searches.searchId)).limit(pageSize + 1);
    const page = rows.slice(0, pageSize);
    const ids = page.map((row) => row.searchId);
    const results = ids.length ? await this.db.select({ searchId: searchResults.searchId, destinationId: searchResults.destinationId, name: searchResults.name, country: searchResults.country, score: searchResults.score })
      .from(searchResults).where(inArray(searchResults.searchId, ids)).orderBy(searchResults.rank) : [];
    const items: HistoryItem[] = page.map((row) => ({
      searchId: row.searchId, activity: row.activity, generatedAt: (row.completedAt ?? row.createdAt).toISOString(),
      expiresAt: row.expiresAt.toISOString(), stale: true,
      results: results.filter((result) => result.searchId === row.searchId).map(({ searchId: _id, ...result }) => result),
    }));
    return { items, nextCursor: rows.length > pageSize ? `${page.at(-1)!.createdAt.toISOString()}|${page.at(-1)!.searchId}` : null };
  }

  async deleteHistory(ownerId: string, searchId: string): Promise<boolean> {
    const rows = await this.db.delete(searches).where(and(eq(searches.userId, ownerId), eq(searches.searchId, searchId))).returning({ id: searches.searchId });
    return rows.length > 0;
  }

  async clearHistory(ownerId: string): Promise<number> {
    const rows = await this.db.delete(searches).where(eq(searches.userId, ownerId)).returning({ id: searches.searchId });
    return rows.length;
  }

  async getRepeatRequest(ownerId: string, searchId: string): Promise<SearchRequest | null> {
    const [row] = await this.db.select({ version: searches.requestSchemaVersion, snapshot: searches.requestSnapshot }).from(searches)
      .where(and(eq(searches.userId, ownerId), eq(searches.searchId, searchId))).limit(1);
    if (!row || row.version !== 1) return null;
    return refreshedRepeatRequest(row.snapshot);
  }
}

function preferenceRow(row: typeof userPreferences.$inferSelect): ProfilePreferences {
  return {
    transport: row.transport,
    maxTravelMinutes: row.maxTravelMinutes,
    maxDistanceKm: row.maxDistanceKm,
    activities: row.activities,
    minimumTemperature: row.minimumTemperature,
    maximumRainProbability: row.maximumRainProbability,
    maximumWindSpeed: row.maximumWindSpeed,
  };
}

export class DrizzleProfileRepository implements ProfileRepository {
  constructor(private readonly db: AppDatabase) {}

  async getPreferences(ownerId: string): Promise<ProfilePreferences | null> {
    const [row] = await this.db.select().from(userPreferences).where(eq(userPreferences.userId, ownerId)).limit(1);
    return row ? preferenceRow(row) : null;
  }

  async savePreferences(ownerId: string, preferences: ProfilePreferences): Promise<ProfilePreferences> {
    const [row] = await this.db.insert(userPreferences).values({ userId: ownerId, ...preferences, updatedAt: new Date() })
      .onConflictDoUpdate({ target: userPreferences.userId, set: { ...preferences, updatedAt: new Date() } }).returning();
    return preferenceRow(row);
  }

  async exportData(ownerId: string): Promise<UserDataExport | null> {
    const [account] = await this.db.select({ email: users.email, name: users.name, emailVerified: users.emailVerified, twoFactorEnabled: users.twoFactorEnabled, createdAt: users.createdAt }).from(users).where(eq(users.id, ownerId)).limit(1);
    if (!account) return null;
    const [providerRows, sessionRows, passkeyRows] = await Promise.all([
      this.db.select({ provider: authAccounts.providerId }).from(authAccounts).where(eq(authAccounts.userId, ownerId)),
      this.db.select({ createdAt: authSessions.createdAt, updatedAt: authSessions.updatedAt, expiresAt: authSessions.expiresAt }).from(authSessions).where(eq(authSessions.userId, ownerId)).orderBy(desc(authSessions.createdAt)),
      this.db.select({ count: count() }).from(authPasskeys).where(eq(authPasskeys.userId, ownerId)),
    ]);
    const preferences = await this.getPreferences(ownerId);
    const ownedSearches = await this.db.select({
      searchId: searches.searchId, status: searches.status, activity: searches.activity,
      radiusBand: searches.radiusBand, tripLengthBand: searches.tripLengthBand,
      selectedDestinationId: searches.selectedDestinationId, createdAt: searches.createdAt, completedAt: searches.completedAt,
    }).from(searches).where(eq(searches.userId, ownerId)).orderBy(desc(searches.createdAt));
    const searchIds = ownedSearches.map((item) => item.searchId);
    const results = searchIds.length ? await this.db.select({
      searchId: searchResults.searchId, destinationId: searchResults.destinationId, rank: searchResults.rank,
      name: searchResults.name, country: searchResults.country, score: searchResults.score,
      distanceBand: searchResults.distanceBand, createdAt: searchResults.createdAt,
    }).from(searchResults).where(inArray(searchResults.searchId, searchIds)) : [];
    const favorites = await this.db.select({
      destinationId: favoriteDestinations.destinationId,
      destinationSnapshot: favoriteDestinations.destinationSnapshot,
      sourceGeneratedAt: favoriteDestinations.sourceGeneratedAt,
      createdAt: favoriteDestinations.createdAt,
    }).from(favoriteDestinations).where(eq(favoriteDestinations.userId, ownerId)).orderBy(desc(favoriteDestinations.createdAt));
    return {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      account: { email: account.email, name: account.name, emailVerified: account.emailVerified, createdAt: account.createdAt.toISOString() },
      loginProviders: [...new Set(providerRows.map((row) => row.provider))].sort(),
      sessions: sessionRows.map((session) => ({ createdAt: session.createdAt.toISOString(), updatedAt: session.updatedAt.toISOString(), expiresAt: session.expiresAt.toISOString() })),
      security: { passkeyCount: passkeyRows[0]?.count ?? 0, twoFactorEnabled: account.twoFactorEnabled === true },
      preferences,
      favorites: favorites.map((favorite) => ({ ...favorite, sourceGeneratedAt: favorite.sourceGeneratedAt.toISOString(), createdAt: favorite.createdAt.toISOString() })),
      searches: ownedSearches.map((search) => ({
        ...search,
        createdAt: search.createdAt.toISOString(),
        completedAt: search.completedAt?.toISOString() ?? null,
        results: results.filter((result) => result.searchId === search.searchId).map(({ searchId: _searchId, ...result }) => ({ ...result, createdAt: result.createdAt.toISOString() })),
      })),
    };
  }

  async deleteAccount(ownerId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      await tx.update(searches).set({ userId: null, requestSchemaVersion: null, requestSnapshot: null }).where(eq(searches.userId, ownerId));
      const deleted = await tx.delete(users).where(eq(users.id, ownerId)).returning({ id: users.id });
      return deleted.length > 0;
    });
  }
}

function eventColumns(event: AnalyticsEvent) {
  const base = {
    eventId: event.eventId,
    searchId: event.searchId,
    anonymousSessionId: event.anonymousSessionId,
    eventName: event.eventName,
    schemaVersion: event.schemaVersion,
    occurredAt: new Date(event.occurredAt),
    requestId: event.requestId,
  };
  if (event.eventName === "search_completed" || event.eventName === "search_empty") {
    return { ...base, durationMs: event.durationMs, candidatesFound: event.candidatesFound, candidatesDisplayed: event.candidatesDisplayed,
      providerSuccessCount: event.providerSuccessCount, providerFailureCount: event.providerFailureCount,
      fallbackCount: event.fallbackCount, fallbackKind: event.fallbackKind, routingAvailable: event.routingAvailable,
      placesAvailable: event.placesAvailable, weatherAvailable: event.weatherAvailable };
  }
  if (event.eventName === "search_failed") return { ...base, durationMs: event.durationMs };
  if (event.eventName === "destination_opened" || event.eventName === "destination_selected" || event.eventName === "route_opened") {
    return { ...base, destinationId: event.destinationId };
  }
  return base;
}

export class DrizzleAnalyticsEventRepository implements AnalyticsEventRepository {
  constructor(private readonly db: AppDatabase) {}

  async record(event: AnalyticsEvent): Promise<void> {
    const occurredAt = new Date(event.occurredAt);
    await this.db.transaction(async (tx) => {
      await tx.insert(searches).values({
        searchId: event.searchId,
        anonymousSessionId: event.anonymousSessionId,
        status: event.eventName === "search_failed" ? "failed" : event.eventName === "search_empty" ? "empty" : event.eventName === "search_completed" ? "completed" : "started",
        radiusBand: event.eventName === "search_started" ? event.radiusBand : undefined,
        tripLengthBand: event.eventName === "search_started" ? event.tripLengthBand : undefined,
        createdAt: occurredAt,
        completedAt: event.eventName === "search_completed" || event.eventName === "search_empty" || event.eventName === "search_failed" ? occurredAt : undefined,
        expiresAt: expiresAt(occurredAt),
      }).onConflictDoNothing();

      const [storedSearch] = await tx.select({ anonymousSessionId: searches.anonymousSessionId }).from(searches).where(eq(searches.searchId, event.searchId)).limit(1);
      if (!storedSearch || storedSearch.anonymousSessionId !== event.anonymousSessionId) return;

      const inserted = await tx.insert(analyticsEvents).values(eventColumns(event)).onConflictDoNothing({ target: analyticsEvents.eventId }).returning({ eventId: analyticsEvents.eventId });
      if (!inserted.length) return;

      if (event.eventName === "search_started") {
        await tx.update(searches).set({ radiusBand: event.radiusBand, tripLengthBand: event.tripLengthBand }).where(eq(searches.searchId, event.searchId));
      } else if (event.eventName === "search_completed" || event.eventName === "search_empty" || event.eventName === "search_failed") {
        await tx.update(searches).set({ status: event.eventName === "search_completed" ? "completed" : event.eventName === "search_empty" ? "empty" : "failed", completedAt: occurredAt }).where(eq(searches.searchId, event.searchId));
      } else if (event.eventName === "destination_selected") {
        await tx.update(searches).set({ selectedDestinationId: event.destinationId }).where(eq(searches.searchId, event.searchId));
      }

      if (event.eventName === "destination_opened" || event.eventName === "destination_selected" || event.eventName === "route_opened") {
        await tx.insert(searchActions).values({ eventId: event.eventId, searchId: event.searchId, kind: event.eventName, destinationId: event.destinationId, occurredAt });
      } else if (event.eventName === "recommendation_feedback_submitted") {
        await tx.insert(recommendationFeedback).values({ eventId: event.eventId, searchId: event.searchId, value: event.feedbackValue, reason: event.feedbackReason, occurredAt }).onConflictDoNothing({ target: recommendationFeedback.searchId });
      }
    });
  }

  async metrics(): Promise<AnalyticsMetrics> {
    const result = await this.db.execute(sql<{
      searches_started: number; searches_completed: number; empty_count: number; failed_count: number;
      route_opened_completed: number; fallback_searches: number; p50_duration: number | null;
    }>`select
      count(distinct search_id) filter (where event_name = 'search_started')::int as searches_started,
      count(distinct search_id) filter (where event_name = 'search_completed')::int as searches_completed,
      count(distinct search_id) filter (where event_name = 'search_empty')::int as empty_count,
      count(distinct search_id) filter (where event_name = 'search_failed')::int as failed_count,
      count(distinct search_id) filter (where event_name = 'route_opened' and search_id in (select search_id from analytics_events where event_name = 'search_completed'))::int as route_opened_completed,
      count(distinct search_id) filter (where event_name = 'search_completed' and fallback_count > 0)::int as fallback_searches,
      percentile_cont(0.5) within group (order by duration_ms) filter (where event_name = 'search_completed')::float as p50_duration
    from analytics_events`);
    const row = result.rows[0];
    const ratio = (value: number, total: number) => total ? Number((value / total).toFixed(4)) : 0;
    const searchesStarted = Number(row.searches_started);
    const searchesCompleted = Number(row.searches_completed);
    return {
      searchesStarted,
      searchesCompleted,
      emptyRate: ratio(Number(row.empty_count), searchesStarted),
      errorRate: ratio(Number(row.failed_count), searchesStarted),
      routeOpenConversion: ratio(Number(row.route_opened_completed), searchesCompleted),
      fallbackRate: ratio(Number(row.fallback_searches), searchesCompleted),
      p50SearchDurationMs: row.p50_duration === null ? null : Number(row.p50_duration),
    };
  }
}

export class DrizzleRetentionRepository implements RetentionRepository {
  constructor(private readonly db: AppDatabase) {}

  async cleanup(options: RetentionCleanupOptions): Promise<RetentionCleanupResult> {
    const [{ value }] = await this.db.select({ value: count() }).from(searches).where(lt(searches.expiresAt, options.cutoff));
    if (options.dryRun || value === 0) return { matched: value, deleted: 0, dryRun: options.dryRun };
    const ids = await this.db.select({ searchId: searches.searchId }).from(searches)
      .where(lt(searches.expiresAt, options.cutoff)).orderBy(searches.expiresAt, searches.searchId).limit(options.batchSize);
    const deleted = await this.db.delete(searches).where(and(lt(searches.expiresAt, options.cutoff), inArray(searches.searchId, ids.map((item) => item.searchId)))).returning({ searchId: searches.searchId });
    return { matched: value, deleted: deleted.length, dryRun: false };
  }
}

// Retained for unit callers that need an empty metrics value without a database.
export const emptyAnalyticsMetrics = (): AnalyticsMetrics => calculateAnalyticsMetrics([]);
