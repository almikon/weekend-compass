import type { AnalyticsEvent } from "../analytics-events";
import type { AnalyticsMetrics } from "../analytics-metrics";
import type { SearchRequest, SearchResponse } from "../types";
import type { ProfilePreferences } from "../profile";

export interface SearchRepository {
  saveCompletedSearch(request: SearchRequest, response: SearchResponse, ownerId?: string): Promise<void>;
}

export interface UserDataExport {
  schemaVersion: 1;
  exportedAt: string;
  account: { id: string; email: string; createdAt: string };
  preferences: ProfilePreferences | null;
  searches: Array<Record<string, unknown>>;
}

export interface ProfileRepository {
  getPreferences(ownerId: string): Promise<ProfilePreferences | null>;
  savePreferences(ownerId: string, preferences: ProfilePreferences): Promise<ProfilePreferences>;
  exportData(ownerId: string): Promise<UserDataExport | null>;
  deleteAccount(ownerId: string): Promise<boolean>;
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
