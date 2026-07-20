import { describe, expect, it } from "vitest";
import { createSearchIdentity } from "./client-analytics";

describe("search identity", () => {
  it("generates opaque unique search IDs", () => {
    const first = createSearchIdentity();
    const second = createSearchIdentity();
    expect(first.searchId).toMatch(/^[0-9a-f-]{36}$/);
    expect(first.searchId).not.toBe(second.searchId);
    expect(first.searchId).not.toContain("51.5074");
  });
});
