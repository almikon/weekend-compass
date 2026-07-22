import { after, NextResponse } from "next/server";
import { InputValidationError } from "@/lib/errors";
import { logServer } from "@/lib/logger";
import { getOrCreateRequestId, getProviderCalls, withRequestContext } from "@/lib/request-context";
import { cacheMetricsSnapshot } from "@/lib/cache/metrics";
import { parseSearchRequest } from "@/lib/search-schema";
import { searchDestinations } from "@/lib/search";
import type { SearchMeasurement } from "@/lib/search";
import type { SearchRequest } from "@/lib/types";
import { ANALYTICS_SCHEMA_VERSION, radiusBand } from "@/lib/analytics-events";
import { safeTrack } from "@/lib/analytics";
import { persistCompletedSearch } from "@/lib/storage";
import { getOptionalSession } from "@/lib/auth";
import { rejectCrossOriginMutation } from "@/lib/auth-guard";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { captureException, recordSearchMetric, withSpan } from "@/lib/observability";

const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: Request) {
  const requestId = getOrCreateRequestId(request);
  return withRequestContext(
    requestId,
    async () => {
      const startedAt = Date.now();
      const analyticsAllowed = request.headers.get("x-analytics-consent") === "granted";
      let payload: SearchRequest | undefined;
      try {
        if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
          throw new RequestBodyError(413, "Payload too large");
        }
        const originRejection = rejectCrossOriginMutation(request);
        if (originRejection) return originRejection;
        const session = await getOptionalSession(request);
        const limited = await enforceRateLimit(request, "search", session?.user.id);
        if (limited) return limited;
        const body = await readJsonBody(request, MAX_BODY_BYTES);
        const searchPayload = parseSearchRequest(body);
        payload = searchPayload;
        if (analyticsAllowed) after(() => safeTrack({
          eventId: crypto.randomUUID(),
          eventName: "search_started",
          schemaVersion: ANALYTICS_SCHEMA_VERSION,
          occurredAt: new Date().toISOString(),
          anonymousSessionId: searchPayload.anonymousSessionId,
          searchId: searchPayload.searchId,
          requestId,
          radiusBand: radiusBand(searchPayload.radiusKm),
          tripLengthBand: String(searchPayload.dates.length) as "1" | "2" | "3",
        }));
        let measurement: SearchMeasurement | undefined;
        const result = await withSpan("api.search", { searchId: searchPayload.searchId }, () => searchDestinations(searchPayload, undefined, (value) => { measurement = value; }));
        const providerCalls = getProviderCalls();
        logServer("info", "search_external_api_cost", {
          searchId: searchPayload.searchId,
          providerCalls,
          totalProviderCalls: Object.values(providerCalls).reduce((sum, count) => sum + count, 0),
          estimatedCost: null,
          costStatus: "unknown",
          cache: cacheMetricsSnapshot(),
        });
        const outcome = measurement ?? {
          candidatesFound: 0, candidatesDisplayed: result.destinations.length,
          providerSuccessCount: 0, providerFailureCount: 0, fallbackCount: 0,
          routingAvailable: false, placesAvailable: false, weatherAvailable: false,
        };
        if (analyticsAllowed) after(() => safeTrack({
          eventId: crypto.randomUUID(),
          eventName: result.destinations.length ? "search_completed" : "search_empty",
          schemaVersion: ANALYTICS_SCHEMA_VERSION,
          occurredAt: new Date().toISOString(),
          anonymousSessionId: searchPayload.anonymousSessionId,
          searchId: searchPayload.searchId,
          requestId,
          durationMs: Date.now() - startedAt,
          ...outcome,
        }));
        after(() => persistCompletedSearch(searchPayload, result, undefined, session?.user.id));
        const response = NextResponse.json(result);
        recordSearchMetric(result.destinations.length ? "success" : "empty", Date.now() - startedAt, outcome.fallbackKind ?? "none");
        response.headers.set("x-request-id", requestId);
        return response;
      } catch (error) {
        if (error instanceof RequestBodyError) {
          const response = NextResponse.json({ error: error.message, requestId }, { status: error.status });
          response.headers.set("x-request-id", requestId);
          return response;
        }
        if (error instanceof InputValidationError) {
          const response = NextResponse.json(
            { error: error.message, details: error.details, requestId },
            { status: 400 },
          );
          response.headers.set("x-request-id", requestId);
          return response;
        }
        logServer("error", "search_request_failed", {
          errorName: error instanceof Error ? error.name : "UnknownError",
          searchId: payload?.searchId,
        });
        captureException(error, { stage: "recommendation" });
        recordSearchMetric("error", Date.now() - startedAt);
        if (payload && analyticsAllowed) after(() => safeTrack({
          eventId: crypto.randomUUID(),
          eventName: "search_failed",
          schemaVersion: ANALYTICS_SCHEMA_VERSION,
          occurredAt: new Date().toISOString(),
          anonymousSessionId: payload!.anonymousSessionId,
          searchId: payload!.searchId,
          requestId,
          durationMs: Date.now() - startedAt,
          failureStage: "recommendation",
        }));
        const response = NextResponse.json(
          { error: "Не удалось подобрать направления", requestId },
          { status: 500 },
        );
        response.headers.set("x-request-id", requestId);
        return response;
      }
    },
    request.signal,
  );
}
