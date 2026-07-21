import { describe, expect, it, vi } from "vitest";
import type { SearchRequest, SearchResponse } from "../types";
import type { SearchRepository } from "./contracts";
import { persistCompletedSearch } from "./index";

describe("search persistence boundary", () => {
  it("does not propagate a database failure", async () => {
    const repository: SearchRepository = { saveCompletedSearch: vi.fn().mockRejectedValue(new Error("database offline")) };
    await expect(persistCompletedSearch(
      { searchId: "00000000-0000-4000-8000-000000000001" } as SearchRequest,
      { searchId: "00000000-0000-4000-8000-000000000001" } as SearchResponse,
      repository,
    )).resolves.toBeUndefined();
    expect(repository.saveCompletedSearch).toHaveBeenCalledOnce();
  });
});
