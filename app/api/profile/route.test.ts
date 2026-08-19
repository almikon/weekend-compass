import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  userId: "user-a" as string | null,
  preferences: null as unknown,
  savedOwner: "",
  deletedOwner: "",
}));

vi.mock("@/lib/auth-guard", async () => {
  const { NextResponse } = await import("next/server");
  const session = async () => state.userId
      ? { ok: true, session: { user: { id: state.userId, email: "owner@example.test" } } }
      : { ok: false, response: NextResponse.json({ error: "Требуется вход" }, { status: 401 }) };
  return {
    requireSession: session,
    requireFreshSession: session,
    rejectCrossOriginMutation: () => null,
  };
});

vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { signOut: vi.fn(async () => new Response(null, { headers: { "Set-Cookie": "weekend-compass.session_token=; Max-Age=0; Path=/" } })) } }) }));

vi.mock("@/lib/storage", () => ({
  getRepositories: () => ({ profiles: {
    getPreferences: vi.fn(async () => state.preferences),
    savePreferences: vi.fn(async (ownerId: string, preferences: unknown) => { state.savedOwner = ownerId; return preferences; }),
    deleteAccount: vi.fn(async (ownerId: string) => { state.deletedOwner = ownerId; return true; }),
    exportData: vi.fn(async (ownerId: string) => ({ schemaVersion: 2, ownerId })),
  } }),
}));

import { DELETE, GET, PUT } from "./route";
import { GET as EXPORT } from "./export/route";

const preferences = {
  transport: "car", maxTravelMinutes: 120, maxDistanceKm: 180,
  activities: ["nature", "culture"], minimumTemperature: 10,
  maximumRainProbability: 45, maximumWindSpeed: 30,
};

describe("profile API authorization", () => {
  beforeEach(() => { state.userId = "user-a"; state.preferences = null; state.savedOwner = ""; state.deletedOwner = ""; });

  it("rejects requests without a server-validated session", async () => {
    state.userId = null;
    expect((await GET(new Request("http://localhost/api/profile"))).status).toBe(401);
    expect((await EXPORT(new Request("http://localhost/api/profile/export"))).status).toBe(401);
  });

  it("uses the session owner and ignores any owner supplied by the client", async () => {
    const response = await PUT(new Request("http://localhost/api/profile", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...preferences, ownerId: "user-b" }),
    }));
    expect(response.status).toBe(400);
    const accepted = await PUT(new Request("http://localhost/api/profile", {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(preferences),
    }));
    expect(accepted.status).toBe(200);
    expect(state.savedOwner).toBe("user-a");
  });

  it("requires explicit deletion confirmation and deletes only the session owner", async () => {
    const rejected = await DELETE(new Request("http://localhost/api/profile", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" }));
    expect(rejected.status).toBe(400);
    const accepted = await DELETE(new Request("http://localhost/api/profile", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation: "УДАЛИТЬ", ownerId: "user-b" }) }));
    expect(accepted.status).toBe(200);
    expect(state.deletedOwner).toBe("user-a");
    expect(accepted.headers.get("set-cookie")).toContain("Max-Age=0");
  });

  it("exports the session owner's data as a non-cacheable attachment", async () => {
    const response = await EXPORT(new Request("http://localhost/api/profile/export"));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toMatchObject({ schemaVersion: 2, ownerId: "user-a" });
  });
});
