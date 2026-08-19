import type { AnalyticsEvent } from "../analytics-events";
import type { AnalyticsMetrics } from "../analytics-metrics";
import type { SearchRequest, SearchResponse } from "../types";
import type { ProfilePreferences } from "../profile";
import type { Destination } from "../types";

export interface SearchRepository {
  saveCompletedSearch(request: SearchRequest, response: SearchResponse, ownerId?: string): Promise<void>;
}

export interface FavoriteItem {
  destinationId: string;
  destination: Destination;
  sourceSearchId: string | null;
  sourceGeneratedAt: string;
  savedAt: string;
  stale: true;
}

export interface HistoryItem {
  searchId: string;
  activity: string | null;
  generatedAt: string;
  expiresAt: string;
  stale: true;
  results: Array<{ destinationId: string; name: string; country: string | null; score: number }>;
}

export interface SavedTripsRepository {
  addFavorite(ownerId: string, searchId: string, destinationId: string): Promise<FavoriteItem | null>;
  removeFavorite(ownerId: string, destinationId: string): Promise<boolean>;
  listFavorites(ownerId: string): Promise<FavoriteItem[]>;
  listHistory(ownerId: string, cursor?: string, limit?: number): Promise<{ items: HistoryItem[]; nextCursor: string | null }>;
  deleteHistory(ownerId: string, searchId: string): Promise<boolean>;
  clearHistory(ownerId: string): Promise<number>;
  getRepeatRequest(ownerId: string, searchId: string): Promise<SearchRequest | null>;
}

export interface UserDataExport {
  schemaVersion: 2;
  exportedAt: string;
  account: { email: string; name: string; emailVerified: boolean; createdAt: string };
  loginProviders: string[];
  sessions: Array<{ createdAt: string; updatedAt: string; expiresAt: string }>;
  security: { passkeyCount: number; twoFactorEnabled: boolean };
  preferences: ProfilePreferences | null;
  searches: Array<Record<string, unknown>>;
  favorites: Array<Record<string, unknown>>;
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
