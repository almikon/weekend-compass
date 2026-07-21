import type { SearchRequest, SearchResponse } from "./types";
import { createSearchIdentity } from "./client-analytics";

export async function runRepeatedSearch(searchId: string, fetcher: typeof fetch = fetch, createIdentity = createSearchIdentity): Promise<{ request: SearchRequest; response: SearchResponse }> {
  const templateResponse = await fetcher(`/api/history/${searchId}/repeat`, { cache: "no-store" });
  if (!templateResponse.ok) throw new Error("Repeat template is unavailable");
  const template = await templateResponse.json() as { searchRequest: SearchRequest };
  const searchRequest = { ...template.searchRequest, ...createIdentity() };
  const response = await fetcher("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(searchRequest) });
  if (!response.ok) throw new Error("Fresh search failed");
  return { request: searchRequest, response: await response.json() as SearchResponse };
}
