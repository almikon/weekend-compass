import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ userId: "owner-a" as string | null, owner: "", cursor: "", cleared: "" }));
vi.mock("@/lib/auth-guard", async () => { const { NextResponse } = await import("next/server"); return { requireSession: async () => state.userId ? { ok: true, session: { user: { id: state.userId } } } : { ok: false, response: NextResponse.json({}, { status: 401 }) }, rejectCrossOriginMutation: () => null }; });
vi.mock("@/lib/storage", () => ({ getRepositories: () => ({ savedTrips: {
  listHistory: vi.fn(async (owner: string, cursor?: string) => { state.owner = owner; state.cursor = cursor ?? ""; return { items: [], nextCursor: null }; }),
  clearHistory: vi.fn(async (owner: string) => { state.cleared = owner; return 3; }),
} }) }));
import { DELETE, GET } from "./route";

describe("history API", () => {
  beforeEach(() => { state.userId = "owner-a"; state.owner = ""; state.cursor = ""; state.cleared = ""; });
  it("paginates only the session owner's history", async () => { const response = await GET(new Request("http://localhost/api/history?cursor=2026-07-01T00%3A00%3A00.000Z")); expect(response.status).toBe(200); expect(state).toMatchObject({ owner: "owner-a", cursor: "2026-07-01T00:00:00.000Z" }); });
  it("requires confirmation before clearing", async () => {
    expect((await DELETE(new Request("http://localhost/api/history", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" }))).status).toBe(400);
    const response = await DELETE(new Request("http://localhost/api/history", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation: "ОЧИСТИТЬ" }) }));
    expect(response.status).toBe(200); expect(state.cleared).toBe("owner-a");
  });
  it("rejects guests", async () => { state.userId = null; expect((await GET(new Request("http://localhost/api/history"))).status).toBe(401); });
});
