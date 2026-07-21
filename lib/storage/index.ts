import type { AnalyticsEvent } from "../analytics-events";
import type { AnalyticsSink } from "../analytics";
import { logServer } from "../logger";
import type { SearchRequest, SearchResponse } from "../types";
import type { SearchRepository } from "./contracts";
import { getDatabase } from "./client";
import { DrizzleAnalyticsEventRepository, DrizzleRetentionRepository, DrizzleSearchRepository } from "./repositories";

let repositories: ReturnType<typeof createRepositories> | undefined;

function createRepositories() {
  const db = getDatabase();
  return {
    analytics: new DrizzleAnalyticsEventRepository(db),
    searches: new DrizzleSearchRepository(db),
    retention: new DrizzleRetentionRepository(db),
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

export async function persistCompletedSearch(request: SearchRequest, response: SearchResponse, repository?: SearchRepository): Promise<void> {
  if (!repository && !process.env.DATABASE_URL) return;
  try {
    await (repository ?? getRepositories().searches).saveCompletedSearch(request, response);
  } catch (error) {
    logServer("warn", "search_persistence_failed", { errorName: error instanceof Error ? error.name : "UnknownError", searchId: request.searchId });
  }
}
