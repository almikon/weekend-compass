import type { AnalyticsEvent } from "../analytics-events";
import type { AnalyticsMetrics } from "../analytics-metrics";
import type { SearchRequest, SearchResponse } from "../types";

export interface SearchRepository {
  saveCompletedSearch(request: SearchRequest, response: SearchResponse): Promise<void>;
}

export interface AnalyticsEventRepository {
  record(event: AnalyticsEvent): Promise<void>;
  metrics(): Promise<AnalyticsMetrics>;
}

export interface RetentionCleanupOptions {
  cutoff: Date;
  batchSize: number;
  dryRun: boolean;
}

export interface RetentionCleanupResult {
  matched: number;
  deleted: number;
  dryRun: boolean;
}

export interface RetentionRepository {
  cleanup(options: RetentionCleanupOptions): Promise<RetentionCleanupResult>;
}
