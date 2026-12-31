import { createHash, randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { POST as trip } from "../../app/api/trip/route";
import { POST as share } from "../../app/api/trip/share/route";
import { POST as recordPilot, DELETE as withdrawPilot } from "../../app/api/trip/metrics/route";
import { getSharedCache } from "../cache/redis-cache";
import { createHmac } from "node:crypto";
import * as providers from "../providers";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { count, eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getAuth } from "../auth";
import * as mail from "../email";
import { closeDatabase } from "./client";
import { POST as unlinkMethod } from "../../app/api/account/methods/unlink/route";
import type { AnalyticsEvent } from "../analytics-events";
import type { Destination, SearchRequest, SearchResponse } from "../types";
import { analyticsEvents, authAccounts, authPasskeys, authSessions, authTwoFactors, favoriteDestinations, recommendationFeedback, searchActions, searchResults, searches, userPreferences, users } from "./schema";
import * as schema from "./schema";
import { importCatalog, loadCatalog } from "../catalog/catalog";
import { DrizzleAnalyticsEventRepository, DrizzleProfileRepository, DrizzleRetentionRepository, DrizzleSavedTripsRepository, DrizzleSearchRepository } from "./repositories";

const url = process.env.DATABASE_TEST_URL;
const integration = describe.skipIf(!url);

function request(searchId = randomUUID()): SearchRequest {
  return {
    searchId,
    anonymousSessionId: randomUUID(),
    origin: { latitude: 55.75, longitude: 37.62 },
    originName: "must-not-be-stored",
    radiusKm: 200,
    dates: ["2026-07-25", "2026-07-26"],
    activity: "nature",
    weatherPreferences: { minimumTemperature: 10, maximumRainProbability: 40, maximumWindSpeed: 30 },
  };
}

function destination(id = "city-1"): Destination {
  return {
    id, name: "Тестовый город", country: "RU", coordinates: { latitude: 1, longitude: 2 }, distanceKm: 123,
    estimatedDriveMinutes: 90, routingSource: "routing-provider", score: 80, weatherScore: 80, attractionsScore: 70,
    travelScore: 75, preferenceScore: 85,
    scoreBreakdown: { weather: 80, attractions: 70, travel: 75, preference: 85, weights: { weather: 0.4, attractions: 0.2, travel: 0.2, preference: 0.2 }, weighted: { weather: 32, attractions: 14, travel: 15, preference: 17 }, total: 80 },
    weather: [], attractions: [], attractionsStatus: "live", source: "live", summary: "test",
    explanation: { summary: "test", reasons: ["test"], drawback: "test" },
  };
}

function response(searchId: string, destinations = [destination()]): SearchResponse {
  return { searchId, destinations, generatedAt: new Date().toISOString(), warnings: [] };
}

function routeEvent(search: SearchRequest, eventId = randomUUID()): AnalyticsEvent {
  return { eventId, schemaVersion: 2, eventName: "route_opened", occurredAt: new Date().toISOString(), anonymousSessionId: search.anonymousSessionId, searchId: search.searchId, destinationId: "city-1" };
}

integration("PostgreSQL repositories", () => {
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let searchRepository: DrizzleSearchRepository;
  let analyticsRepository: DrizzleAnalyticsEventRepository;
  let retentionRepository: DrizzleRetentionRepository;
  let profileRepository: DrizzleProfileRepository;
  let savedTripsRepository: DrizzleSavedTripsRepository;

  beforeAll(async () => {
    const parsed = new URL(url!);
    if (!parsed.pathname.endsWith("_test")) throw new Error("DATABASE_TEST_URL must target a database whose name ends with _test");
    pool = new Pool({ connectionString: url });
    // The migration journal lives outside `public`. Reset it as well so this
    // test really proves migrations can rebuild an empty database.
    await pool.query("drop schema if exists drizzle cascade; drop schema if exists public cascade; create schema public");
    db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: "drizzle" });
    searchRepository = new DrizzleSearchRepository(db);
    analyticsRepository = new DrizzleAnalyticsEventRepository(db);
    retentionRepository = new DrizzleRetentionRepository(db);
    profileRepository = new DrizzleProfileRepository(db);
    savedTripsRepository = new DrizzleSavedTripsRepository(db);
  }, 30_000);

  afterAll(async () => pool?.end());

  it("imports one catalog atomically and preserves IDs across edits", async () => {
    const catalog = await loadCatalog("lib/catalog/fixtures");
    const snapshot = () => db.select().from(schema.catalogSnapshot);
    const first = await importCatalog(db, catalog);
    expect(first.changed).toBe(true);
    const original = await snapshot();
    expect(original).toHaveLength(1);
    expect(original[0].digest).toBe(first.version);
    expect(await importCatalog(db, catalog)).toEqual({ ...first, changed: false });
    expect(await snapshot()).toEqual(original);

    await expect(importCatalog(db, { ...catalog, destinations: [] })).rejects.toThrow(/empty/);
    const group = catalog.destinations[0];
    group.slug = "renamed";
    group.destination.name = "Updated";
    // Fail inside PostgreSQL after validation, on a real conflicting update.
    await pool.query("ALTER TABLE catalog_snapshot ADD CONSTRAINT reject_edit CHECK (data #>> '{destinations,0,slug}' <> 'renamed')");
    try {
      await expect(importCatalog(db, catalog)).rejects.toThrow();
      expect(await snapshot()).toEqual(original);
    } finally {
      await pool.query("ALTER TABLE catalog_snapshot DROP CONSTRAINT reject_edit");
    }
    expect((await importCatalog(db, catalog)).version).not.toBe(first.version);
    const updated = await snapshot();
    expect(updated).toHaveLength(1);
    expect(updated[0].data).toEqual(catalog);
  });

  it("upgrades and rolls back the catalog snapshot without losing the previous format", async () => {
    const current = await loadCatalog("catalog");
    const previous = structuredClone(current);
    previous.destinations = previous.destinations.filter(g => ["kolomna", "zvenigorod", "prioksko-terrasny"].includes(g.slug));
    for (const group of previous.destinations) for (const place of group.places) delete place.setting;
    const original = await importCatalog(db, previous);
    const next = await importCatalog(db, current);
    expect(next.changed).toBe(true);
    expect(await importCatalog(db, current)).toEqual({ version: next.version, changed: false });
    expect((await db.select().from(schema.catalogSnapshot))[0].data).toEqual(current);
    expect(await importCatalog(db, previous)).toEqual({ version: original.version, changed: true });
    expect((await db.select().from(schema.catalogSnapshot))[0].data).toEqual(previous);
  });

  it("applies migrations to an empty PostgreSQL database", async () => {
    const result = await pool.query("select to_regclass('public.searches') as searches, to_regclass('public.analytics_events') as events");
    expect(result.rows[0]).toEqual({ searches: "searches", events: "analytics_events" });
  });

  it("keeps anonymous pilot milestones disabled until opt-in and deletes them on withdrawal", async () => {
    const secret = randomUUID();
    const code = randomUUID();
    const key = `wc:pilot:v1:${createHmac("sha256", secret).update(code).digest("hex")}:started`;
    const request = (consent: boolean, method = "POST") => new NextRequest("http://localhost/api/trip/metrics", {
      method, headers: { "content-type": "application/json", cookie: `wc-trip=${code}` },
      body: JSON.stringify({ consent, stage: "started" }),
    });
    try {
      vi.stubEnv("PILOT_METRICS_ENABLED", "false");
      vi.stubEnv("PILOT_METRICS_SECRET", secret);
      vi.stubEnv("TRIP_INVITATIONS", `${createHash("sha256").update(code).digest("hex")}@2099-01-01`);
      expect((await recordPilot(request(true))).status).toBe(404);
      vi.stubEnv("PILOT_METRICS_ENABLED", "true");
      expect((await recordPilot(request(false))).status).toBe(400);
      expect(await getSharedCache().get(key)).toBeNull();
      expect((await recordPilot(request(true))).status).toBe(204);
      expect(await getSharedCache().get(key)).toBe("1");
      expect((await withdrawPilot(request(false, "DELETE"))).status).toBe(204);
      expect(await getSharedCache().get(key)).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("serves invited guests only from the imported catalog, including empty and unavailable states", async () => {
    const code = randomUUID();
    const date = "2099-01-03";
    const catalog = await loadCatalog("lib/catalog/fixtures");
    const place = catalog.destinations[0].places[0];
    place.parking = { latitude: 55.6, longitude: 37.5 };
    place.schedule!.exceptions[date] = [{ open: "10:00", close: "17:00" }];
    const query = (radiusKm: number) => trip(new NextRequest("http://localhost/api/trip", {
      method: "POST", headers: { "content-type": "application/json", cookie: `wc-trip=${code}` },
      body: JSON.stringify({ date, radiusKm, leave: "09:00", homeBy: "20:00", maxMinutes: 120,
        lunchRubles: 500, origin: { latitude: 55.7, longitude: 37.6 } }),
    }));
    const estimate = vi.fn().mockResolvedValue({ durationMinutes: 35, distanceKm: 20, source: "routing-provider" });
    const routing = vi.spyOn(providers, "createOsrmRoutingProvider").mockReturnValue({ estimate });
    const weather = vi.spyOn(providers.weatherProvider, "getForecast").mockRejectedValue(new Error("No forecast"));
    try {
      vi.stubEnv("BETTER_AUTH_SECRET", randomUUID());
      vi.stubEnv("TRIP_INVITATIONS", "");
      expect((await query(100)).status).toBe(403);
      vi.stubEnv("TRIP_INVITATIONS", `${createHash("sha256").update(code).digest("hex")}@2099-01-01`);
      expect((await query(-1)).status).toBe(400);
      await importCatalog(db, catalog);
      const response = await query(100);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      const plan = (await response.json()).plans[0];
      expect(plan.id).toBe(place.id);
      const post = (body: object, invited = false) => share(new NextRequest("http://localhost/api/trip/share", {
        method: "POST", headers: { "content-type": "application/json", cookie: invited ? `wc-trip=${code}` : "" },
        body: JSON.stringify(body),
      }));
      expect((await post({ draft: plan.draft })).status).toBe(403);
      const created = await post({ draft: plan.draft }, true);
      expect(created.status).toBe(201);
      const { id, revoke } = await created.json();
      const view = await post({ id });
      expect(view.headers.get("cache-control")).toContain("no-store");
      expect((await view.json()).summary.stops[0].name).toBe(place.name);
      expect((await post({ id, revoke: id })).status).toBe(403);
      expect((await post({ id, revoke })).status).toBe(200);
      expect((await post({ id })).status).toBe(404);
      expect(estimate).toHaveBeenCalledTimes(2);
      expect(await (await query(1)).json()).toEqual({ plans: [], alternatives: [], unverified: [], unavailable: false });
      await db.delete(schema.catalogSnapshot);
      expect((await query(100)).status).toBe(503);
    } finally {
      weather.mockRestore();
      routing.mockRestore();
      vi.unstubAllEnvs();
      await closeDatabase();
    }
  });

  it("creates and revokes a Better Auth session against the migrated schema", async () => {
    const origin = "http://localhost:3000";
    const email = `${randomUUID()}@example.test`;
    const password = randomUUID();
    const outbox = vi.spyOn(mail, "queueAuthEmail").mockImplementation(() => {});
    try {
      vi.stubEnv("DATABASE_URL", url);
      vi.stubEnv("BETTER_AUTH_SECRET", randomUUID());
      vi.stubEnv("BETTER_AUTH_URL", origin);
      vi.stubEnv("AUTH_EMAIL_ENABLED", "false");
      const auth = getAuth();
      const signup = await auth.api.signUpEmail({ body: { email, password, name: "Test" } });
      expect(signup.token).toBeNull();
      const verification = outbox.mock.calls[0]?.[0];
      expect(verification?.template).toBe("verify-email");
      if (!verification?.url) throw new Error("Missing verification URL");
      const response = await auth.handler(new Request(verification.url));
      expect(response.status).toBeLessThan(400);
      const cookie = response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
      const headers = new Headers({ cookie, origin });
      const session = await auth.api.getSession({ headers });
      expect(session?.user.email).toBe(email);
      expect(session?.user.emailVerified).toBe(true);

      const recordId = randomUUID();
      await db.insert(authAccounts).values({
        id: recordId, accountId: randomUUID(), providerId: "google", userId: signup.user.id,
      });
      const unlinked = await unlinkMethod(new Request(`${origin}/api/account/methods/unlink`, {
        method: "POST", headers: { cookie, origin, "content-type": "application/json" },
        body: JSON.stringify({ accountRecordId: recordId }),
      }));
      expect(unlinked.status).toBe(200);
      const remaining = await db.select({ provider: authAccounts.providerId })
        .from(authAccounts).where(eq(authAccounts.userId, signup.user.id));
      expect(remaining).toEqual([{ provider: "credential" }]);

      const setup = await auth.api.enableTwoFactor({ headers, body: { password, method: "totp" } });
      expect(setup.method).toBe("totp");
      await auth.api.signOut({ headers });
      expect(await auth.api.getSession({ headers })).toBeNull();
    } finally {
      outbox.mockRestore();
      vi.unstubAllEnvs();
      await closeDatabase();
    }
  }, 15_000);

  it("stores a privacy-minimized search and ordered results", async () => {
    const input = request();
    await searchRepository.saveCompletedSearch(input, response(input.searchId));
    const stored = await db.select().from(searches).where(eq(searches.searchId, input.searchId));
    const results = await db.select().from(searchResults).where(eq(searchResults.searchId, input.searchId));
    expect(stored[0]).toMatchObject({ status: "completed", radiusBand: "100-249", tripLengthBand: "2", activity: "nature" });
    expect(stored[0].requestSnapshot).toBeNull();
    expect(results[0]).toMatchObject({ destinationId: "city-1", rank: 1, distanceBand: "100-249" });
    expect(JSON.stringify({ stored, results })).not.toContain("must-not-be-stored");
    expect(JSON.stringify({ stored, results })).not.toContain("55.75");
  });

  it("records route opening and feedback idempotently", async () => {
    const input = request();
    await searchRepository.saveCompletedSearch(input, response(input.searchId));
    const event = routeEvent(input);
    await analyticsRepository.record(event);
    await analyticsRepository.record(event);
    const feedback: AnalyticsEvent = { eventId: randomUUID(), schemaVersion: 2, eventName: "recommendation_feedback_submitted", occurredAt: new Date().toISOString(), anonymousSessionId: input.anonymousSessionId, searchId: input.searchId, feedbackValue: "helpful", feedbackReason: "relevant" };
    await analyticsRepository.record(feedback);
    await analyticsRepository.record(feedback);
    expect((await db.select({ value: count() }).from(analyticsEvents).where(eq(analyticsEvents.eventId, event.eventId)))[0].value).toBe(1);
    expect((await db.select({ value: count() }).from(searchActions).where(eq(searchActions.eventId, event.eventId)))[0].value).toBe(1);
    expect((await db.select({ value: count() }).from(recommendationFeedback).where(eq(recommendationFeedback.searchId, input.searchId)))[0].value).toBe(1);
  });

  it("rolls back the search when result constraints fail", async () => {
    const input = request();
    await expect(searchRepository.saveCompletedSearch(input, response(input.searchId, [destination("duplicate"), destination("duplicate")]))).rejects.toThrow();
    expect(await db.select().from(searches).where(eq(searches.searchId, input.searchId))).toHaveLength(0);
  });

  it("reports dry-run and deletes expired searches with explicit cascades", async () => {
    const input = request();
    await searchRepository.saveCompletedSearch(input, response(input.searchId));
    const event = routeEvent(input);
    await analyticsRepository.record(event);
    await db.update(searches).set({ expiresAt: new Date("2000-01-01T00:00:00Z") }).where(eq(searches.searchId, input.searchId));
    const dryRun = await retentionRepository.cleanup({ cutoff: new Date(), batchSize: 10, dryRun: true });
    expect(dryRun.matched).toBeGreaterThanOrEqual(1);
    expect(await db.select().from(searchActions).where(eq(searchActions.eventId, event.eventId))).toHaveLength(1);
    const deleted = await retentionRepository.cleanup({ cutoff: new Date(), batchSize: 10, dryRun: false });
    expect(deleted.deleted).toBeGreaterThanOrEqual(1);
    expect(await db.select().from(searchActions).where(eq(searchActions.eventId, event.eventId))).toHaveLength(0);
  });

  it("scopes preferences and exports to the authenticated owner", async () => {
    await db.insert(users).values([
      { id: "owner-a", name: "A", email: "a@example.test" },
      { id: "owner-b", name: "B", email: "b@example.test" },
    ]);
    const prefs = { transport: "car" as const, maxTravelMinutes: 120, maxDistanceKm: 180, activities: ["nature" as const], minimumTemperature: 10, maximumRainProbability: 40, maximumWindSpeed: 30 };
    await profileRepository.savePreferences("owner-a", prefs);
    await db.insert(authAccounts).values({ id: "export-account", accountId: "provider-subject-do-not-export", providerId: "google", userId: "owner-a", accessToken: "access-do-not-export" });
    await db.insert(authSessions).values({ id: "export-session", token: "session-do-not-export", userId: "owner-a", ipAddress: "203.0.113.10", userAgent: "private-agent", expiresAt: new Date(Date.now() + 60_000) });
    await db.insert(authPasskeys).values({ id: "export-passkey", name: "Private key name", publicKey: "public-do-not-export", userId: "owner-a", credentialID: "credential-do-not-export", counter: 0, deviceType: "singleDevice", backedUp: false });
    const inputA = request();
    const inputB = request();
    await searchRepository.saveCompletedSearch(inputA, response(inputA.searchId), "owner-a");
    await searchRepository.saveCompletedSearch(inputB, response(inputB.searchId), "owner-b");
    await expect(searchRepository.saveCompletedSearch({ ...inputA, anonymousSessionId: inputB.anonymousSessionId }, response(inputA.searchId), "owner-b")).rejects.toThrow("ownership");
    expect(await profileRepository.getPreferences("owner-b")).toBeNull();
    const exported = await profileRepository.exportData("owner-a");
    expect(exported?.preferences).toEqual(prefs);
    expect(exported?.searches).toHaveLength(1);
    expect(exported).toMatchObject({ schemaVersion: 2, loginProviders: ["google"], security: { passkeyCount: 1, twoFactorEnabled: false } });
    expect(exported?.sessions).toHaveLength(1);
    expect(JSON.stringify(exported)).not.toMatch(new RegExp(`${inputB.searchId}|provider-subject|access-do-not-export|session-do-not-export|203\\.0\\.113|private-agent|public-do-not-export|credential-do-not-export|Private key name`));
  });

  it("deletes identity, preferences and sessions while anonymizing retained searches", async () => {
    await db.insert(users).values({ id: "delete-me", name: "D", email: "delete@example.test" });
    await db.insert(authAccounts).values({ id: "account-delete", accountId: "42", providerId: "google", userId: "delete-me" });
    await db.insert(authSessions).values({ id: "session-delete", token: "token-delete", userId: "delete-me", expiresAt: new Date(Date.now() + 60_000) });
    await db.insert(authPasskeys).values({ id: "passkey-delete", name: "Test", publicKey: "public-key", userId: "delete-me", credentialID: "credential-delete", counter: 0, deviceType: "singleDevice", backedUp: false });
    await db.insert(authTwoFactors).values({ id: "two-factor-delete", secret: "encrypted-secret", backupCodes: "encrypted-codes", userId: "delete-me" });
    await db.insert(userPreferences).values({ userId: "delete-me" });
    const input = request();
    await searchRepository.saveCompletedSearch(input, response(input.searchId), "delete-me");
    await savedTripsRepository.addFavorite("delete-me", input.searchId, "city-1");
    expect(await profileRepository.deleteAccount("delete-me")).toBe(true);
    expect(await profileRepository.deleteAccount("delete-me")).toBe(false);
    expect(await db.select().from(authSessions).where(eq(authSessions.userId, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(authAccounts).where(eq(authAccounts.userId, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(userPreferences).where(eq(userPreferences.userId, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(favoriteDestinations).where(eq(favoriteDestinations.userId, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(users).where(eq(users.id, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(authPasskeys).where(eq(authPasskeys.userId, "delete-me"))).toHaveLength(0);
    expect(await db.select().from(authTwoFactors).where(eq(authTwoFactors.userId, "delete-me"))).toHaveLength(0);
    expect((await db.select().from(searches).where(eq(searches.searchId, input.searchId)))[0]).toMatchObject({
      userId: null,
      requestSchemaVersion: null,
      requestSnapshot: null,
    });
  });

  it("keeps favorites unique and isolated by owner", async () => {
    await db.insert(users).values([{ id: "favorite-a", name: "A", email: "favorite-a@example.test" }, { id: "favorite-b", name: "B", email: "favorite-b@example.test" }]);
    const input = request();
    await searchRepository.saveCompletedSearch(input, response(input.searchId), "favorite-a");
    expect(await savedTripsRepository.addFavorite("favorite-b", input.searchId, "city-1")).toBeNull();
    await savedTripsRepository.addFavorite("favorite-a", input.searchId, "city-1");
    await savedTripsRepository.addFavorite("favorite-a", input.searchId, "city-1");
    expect(await db.select().from(favoriteDestinations).where(eq(favoriteDestinations.userId, "favorite-a"))).toHaveLength(1);
    expect(await savedTripsRepository.listFavorites("favorite-b")).toEqual([]);
    expect(await savedTripsRepository.removeFavorite("favorite-a", "city-1")).toBe(true);
    expect(await savedTripsRepository.removeFavorite("favorite-a", "city-1")).toBe(false);
  });

  it("paginates, repeats and deletes only owned history", async () => {
    await db.insert(users).values([{ id: "history-a", name: "A", email: "history-a@example.test" }, { id: "history-b", name: "B", email: "history-b@example.test" }]);
    const first = request(); const second = request(); const foreign = request();
    await searchRepository.saveCompletedSearch(first, response(first.searchId), "history-a");
    await searchRepository.saveCompletedSearch(second, response(second.searchId), "history-a");
    await searchRepository.saveCompletedSearch(foreign, response(foreign.searchId), "history-b");
    const page = await savedTripsRepository.listHistory("history-a", undefined, 1);
    expect(page.items).toHaveLength(1); expect(page.nextCursor).not.toBeNull();
    expect(await savedTripsRepository.getRepeatRequest("history-b", first.searchId)).toBeNull();
    expect((await savedTripsRepository.getRepeatRequest("history-a", first.searchId))?.searchId).not.toBe(first.searchId);
    expect(await savedTripsRepository.deleteHistory("history-b", first.searchId)).toBe(false);
    expect(await savedTripsRepository.deleteHistory("history-a", first.searchId)).toBe(true);
    expect(await savedTripsRepository.clearHistory("history-a")).toBe(1);
    expect((await savedTripsRepository.listHistory("history-b")).items).toHaveLength(1);
  });
});
