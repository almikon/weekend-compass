import { describe, expect, it, vi } from "vitest";
import { runRepeatedSearch } from "./repeat-search";

describe("repeat search", () => {
  it("uses the saved parameters but calls the current search endpoint", async () => {
    const request = { searchId: "server-id", anonymousSessionId: "server-session", dates: ["2026-07-25"] };
    const currentIdentity = { searchId: "new-id", anonymousSessionId: "current-session" };
    const fresh = { searchId: "new-id", destinations: [], generatedAt: "fresh", warnings: [] };
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ searchRequest: request }) })
      .mockResolvedValueOnce({ ok: true, json: async () => fresh });
    const result = await runRepeatedSearch("old-id", fetcher as unknown as typeof fetch, () => currentIdentity);
    expect(fetcher).toHaveBeenNthCalledWith(2, "/api/search", expect.objectContaining({ method: "POST", body: JSON.stringify({ ...request, ...currentIdentity }) }));
    expect(result.response).toBe(fresh);
  });
});
