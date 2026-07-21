import type { AnalyticsEvent } from "../analytics-events";
import type { AnalyticsSink } from "../analytics";
import { logServer } from "../logger";
import type { SearchRequest, SearchResponse } from "../types";
import type { SearchRepository } from "./contracts";
import { getDatabase } from "./client";
import { DrizzleAnalyticsEventRepository, DrizzleProfileRepository, DrizzleRetentionRepository, DrizzleSavedTripsRepository, DrizzleSearchRepository } from "./repositories";

let repositories: ReturnType<typeof createRepositories> | undefined;

function createRepositories() {
  const db = getDatabase();
  return {
    analytics: new DrizzleAnalyticsEventRepository(db),
    searches: new DrizzleSearchRepository(db),
    retention: new DrizzleRetentionRepository(db),
    profiles: new DrizzleProfileRepository(db),
    savedTrips: new DrizzleSavedTripsRepository(db),
  };
}

export function getRepositories() {
  return repositories ??= createRepositories();
}

export class PostgresAnalyticsSink implements AnalyticsSink {
  track(event: AnalyticsEvent): Promise<void> {
    return getRepositories().analytics.record(event);
  }
}

export async function persistCompletedSearch(request: SearchRequest, response: SearchResponse, repository?: SearchRepository, ownerId?: string): Promise<void> {
  if (!repository && !process.env.DATABASE_URL) return;
  try {
    await (repository ?? getRepositories().searches).saveCompletedSearch(request, response, ownerId);
  } catch (error) {
    logServer("warn", "search_persistence_failed", { errorName: error instanceof Error ? error.name : "UnknownError", searchId: request.searchId });
  }
}
