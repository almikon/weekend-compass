import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ userId: "owner-a" as string | null, owners: [] as string[], removed: [] as string[] }));
vi.mock("@/lib/auth-guard", async () => {
  const { NextResponse } = await import("next/server");
  return { requireSession: async () => state.userId ? { ok: true, session: { user: { id: state.userId } } } : { ok: false, response: NextResponse.json({ error: "Требуется вход" }, { status: 401 }) }, rejectCrossOriginMutation: () => null };
});
vi.mock("@/lib/storage", () => ({ getRepositories: () => ({ savedTrips: {
  listFavorites: vi.fn(async (owner: string) => { state.owners.push(owner); return []; }),
  addFavorite: vi.fn(async (owner: string) => { state.owners.push(owner); return { destinationId: "city-1" }; }),
  removeFavorite: vi.fn(async (owner: string, id: string) => { state.owners.push(owner); state.removed.push(id); return true; }),
} }) }));
import { DELETE, GET, POST } from "./route";

describe("favorites API ownership", () => {
  beforeEach(() => { state.userId = "owner-a"; state.owners = []; state.removed = []; });
  it("rejects guests", async () => { state.userId = null; expect((await GET(new Request("http://localhost/api/favorites"))).status).toBe(401); });
  it("binds mutations to the session owner", async () => {
    const response = await POST(new Request("http://localhost/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ searchId: "11111111-1111-4111-8111-111111111111", destinationId: "city-1", ownerId: "owner-b" }) }));
    expect(response.status).toBe(400);
    const accepted = await POST(new Request("http://localhost/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ searchId: "11111111-1111-4111-8111-111111111111", destinationId: "city-1" }) }));
    expect(accepted.status).toBe(200); expect(state.owners).toEqual(["owner-a"]);
  });
  it("makes removal idempotent at the HTTP boundary", async () => {
    const response = await DELETE(new Request("http://localhost/api/favorites", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destinationId: "missing" }) }));
    expect(response.status).toBe(200); expect(await response.json()).toEqual({ deleted: true });
  });
});
