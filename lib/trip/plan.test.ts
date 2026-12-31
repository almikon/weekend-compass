import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { loadCatalog } from "../catalog/catalog";
import type { RouteEstimate } from "../types";
import { inviteExpiry } from "./invite";
import { buildPlan, moscowDay, planTrips, tripInput, type TripInput } from "./plan";

const input: TripInput = {
  date: "2027-01-03", leave: "09:00", homeBy: "20:00",
  origin: { latitude: 55.7, longitude: 37.6 }, radiusKm: 200, maxMinutes: 120, lunchRubles: 800,
};
const drive: RouteEstimate = { distanceKm: 100, durationMinutes: 105, source: "routing-provider" };
const back = { ...drive, durationMinutes: 125 };
const fixture = async () => {
  const catalog = await loadCatalog("lib/catalog/fixtures");
  const group = catalog.destinations[0];
  const place = group.places[0];
  place.parking = { latitude: 55.5, longitude: 37.6 };
  return { catalog, group, place };
};

describe("guest day", () => {
  it("accepts unique catalog interests, prioritizes matches and keeps alternatives", async () => {
    const valid = { ...input, date: "2099-01-01" };
    for (const interests of [["missing"], ["nature", "nature"], [null]]) {
      expect(tripInput.safeParse({ ...valid, interests }).success).toBe(false);
    }
    const catalog = await loadCatalog("catalog");
    const run = (interests: string[]) => planTrips({ ...input, interests }, catalog,
      { estimate: async () => drive }, async () => null);
    const all = await run([]);
    const chosen = await run(["nature", "active"]);
    expect(chosen.plans[0].matches).toEqual(["Природа", "Активный отдых"]);
    expect(chosen.plans).toHaveLength(3);
    expect(all.plans).toHaveLength(3);
    expect(all.plans.every(p => !p.matches.length)).toBe(true);
  });
  it("requires a driver, valid ages and explicit permission for each child and pet", async () => {
    const { group, place } = await fixture();
    const party = { adults: 2, ages: [3, 17], older: false, pet: false };
    const valid = { ...input, date: "2099-01-01", party };
    expect(tripInput.safeParse(valid).success).toBe(true);
    for (const change of [{ adults: 0 }, { adults: 8 }, { ages: [-1] }, { ages: [18] }, { ages: [3.5] }, { pet: 1 }]) {
      expect(tripInput.safeParse({ ...valid, party: { ...party, ...change } }).success).toBe(false);
    }
    const run = () => buildPlan({ ...input, party }, group, place, drive, back);
    expect(run()).toBeUndefined();
    place.minimumAge = 4;
    expect(run()).toBeUndefined();
    place.minimumAge = 3;
    expect(run()?.people).toBe(4);
    party.pet = true;
    expect(run()).toBeUndefined();
    place.petsAllowed = false;
    expect(run()).toBeUndefined();
    place.petsAllowed = true;
    expect(run()?.cost.lunch).toBe(3200);
    party.older = true;
    expect(run()).toBeUndefined();
    place.accessibility = "Ramp";
    place.exertion = "Short walk";
    expect(run()?.people).toBe(4);
  });

  it("charges the right admission by exact age and counts the car once", async () => {
    const group = (await loadCatalog("catalog")).destinations.find(g => g.slug === "kolomna")!;
    const party = { adults: 2, ages: [0, 3, 6, 7, 17], older: false, pet: false };
    const cost = buildPlan({ ...input, party }, group, group.places[0], drive, back)?.cost;
    expect(cost).toEqual({ ticket: 1100, lunch: 5600, fuel: 1040, subtotal: 7740 });
  });
  it("respects the Moscow date, future dates and local time bounds", () => {
    expect(moscowDay(Date.parse("2026-12-31T21:00Z"))).toBe("2027-01-01");
    const valid = { ...input, date: "2099-01-01" };
    expect(tripInput.safeParse(valid).success).toBe(true);
    for (const change of [{ date: moscowDay() }, { homeBy: "08:00" }, { maxMinutes: 0 }, { origin: { latitude: 1, longitude: 1 } }]) {
      expect(tripInput.safeParse({ ...valid, ...change }).success).toBe(false);
    }
  });

  it("includes all buffers, lunch and the independently routed return", async () => {
    const { group, place } = await fixture();
    const plan = buildPlan({ ...input, homeBy: "15:20" }, group, place, drive, back);
    expect(plan?.events.map(([time]) => time)).toEqual(["09:00", "10:45", "11:00", "11:45", "12:00", "13:00", "13:15", "15:20"]);
    expect(plan?.cost).toEqual({ ticket: null, lunch: 800, fuel: 1040, subtotal: 1840 });
    expect(buildPlan({ ...input, homeBy: "15:19" }, group, place, drive, back)).toBeUndefined();
    expect(buildPlan({ ...input, maxMinutes: 104 }, group, place, drive, back)).toBeUndefined();
  });

  it("does not schedule closed days, expired hours, short intervals or unconfirmed booking", async () => {
    const { group, place } = await fixture();
    const build = () => buildPlan(input, group, place, drive, back);
    place.schedule!.exceptions[input.date] = [];
    expect(build()).toBeUndefined();
    place.schedule!.exceptions[input.date] = [{ open: "10:00", close: "11:44" }];
    expect(build()).toBeUndefined();
    place.schedule!.exceptions[input.date][0].close = "11:45";
    expect(build()).toBeDefined();
    place.schedule!.validThrough = "2027-01-02";
    expect(build()).toBeUndefined();
    place.schedule!.validThrough = input.date;
    place.bookingRequired = null;
    expect(build()).toBeUndefined();
  });

  it("uses the dated guided departure and fee only on the verified day", async () => {
    const { group, place } = await fixture();
    place.schedule = null;
    place.visitCheck = {
      date: input.date, sessionStarts: ["10:00", "11:00", "12:00"], notes: "Test",
      route: { source: place.sources[0], target: "parking", publicOrigin: input.origin, provider: "osrm", outboundMinutes: 1, returnMinutes: 1 },
      tariffs: [{ minAge: 18, maxAge: null, rubles: 1100 }],
    };
    const plan = buildPlan(input, group, place, { ...drive, durationMinutes: 106 }, back);
    expect(plan?.events[2][0]).toBe("12:00");
    expect(plan?.cost.ticket).toBe(1100);
    expect(buildPlan({ ...input, date: "2027-01-04" }, group, place, drive, back)).toBeUndefined();
  });

  it("distinguishes no matches, missing routes, and unavailable forecasts", async () => {
    const { catalog } = await fixture();
    const forecast = vi.fn().mockRejectedValue(new Error());
    const routing = { estimate: vi.fn().mockResolvedValue(drive) };
    expect(await planTrips({ ...input, radiusKm: 1 }, catalog, routing, forecast)).toEqual({ plans: [], unavailable: false });
    expect(routing.estimate).not.toHaveBeenCalled();
    routing.estimate.mockResolvedValueOnce({ ...drive, source: "estimate" });
    expect(await planTrips(input, catalog, routing, forecast)).toEqual({ plans: [], unavailable: true });
    const result = await planTrips(input, catalog, routing, forecast);
    expect(result.plans[0].weather).toBeNull();
    expect(result.plans[0].id).toBe("demo-trail");
  });

  it("denies absent, revoked or expired invitations", () => {
    const code = "test".repeat(10);
    const list = `${createHash("sha256").update(code).digest("hex")}@2027-01-01T00:00:00Z`;
    expect(inviteExpiry(code, list, 0)).toBeInstanceOf(Date);
    expect(inviteExpiry(code, "", 0)).toBeNull();
    expect(inviteExpiry(undefined, list, 0)).toBeNull();
    expect(inviteExpiry(code, list, Date.parse("2027-01-01"))).toBeNull();
  });
});
