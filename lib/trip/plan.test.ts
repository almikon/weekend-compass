import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { loadCatalog } from "../catalog/catalog";
import type { RouteEstimate } from "../types";
import { inviteExpiry } from "./invite";
import { buildPlan, moscowDay, planTrips, tripInput, type TripInput } from "./plan";
import { assessRain, type TripForecast } from "./rain";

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

const forecastAt = (end: string, rainProbability = 60): TripForecast => ({
  utcOffsetSeconds: 10800, days: [], hours: [{
    localTime: `${input.date}T${end}`, precipitation: 0, rainProbability, temperature: null,
    windSpeed: null, cloudCover: null, weatherCode: null,
  }],
});

describe("rain during the trip", () => {
  it("matches only overlapping local hours, including walks, without treating missing data as dry", () => {
    const stop = { name: "Парк", setting: "outdoor" as const, start: "11:15", end: "12:00" };
    const run = (data: TripForecast | null) => assessRain(input.date, [stop], data);
    expect(run(forecastAt("11:00")).warnings).toEqual([]);
    expect(run(forecastAt("13:00")).warnings).toEqual([]);
    expect(run(forecastAt("12:00", 50)).warnings).toEqual(["11:15–12:00 · Парк"]);
    expect(run(forecastAt("12:00", 49))).toMatchObject({ warnings: [], missingHours: false });
    expect(run(null)).toMatchObject({ warnings: [], missingHours: true });
    expect(run({ ...forecastAt("12:00"), utcOffsetSeconds: 0 }).missingHours).toBe(true);
    const data = forecastAt("13:00", 0);
    data.hours[0].precipitation = 0.2;
    expect(assessRain(input.date, [stop, { name: "Музей", setting: "indoor", start: "12:30",
      end: "13:00", walkMinutes: 15 }], data).warnings).toEqual(["12:00–12:15 · переход к месту «Музей»"]);
  });

  it("ranks a dry venue, recomputes its route, timing and fares, and rejects unavailable replacements", async () => {
    const { catalog, group, place } = await fixture();
    place.setting = "outdoor";
    const museum = structuredClone(group);
    museum.destination.name = "Музей";
    const hall = museum.places[0];
    hall.id = "museum";
    hall.setting = "indoor";
    hall.categoryIds = ["history"];
    hall.parking = { latitude: 55.4, longitude: 37.6 };
    hall.tariffs = [{ minAge: 0, maxAge: null, rubles: 400 }];
    hall.schedule!.exceptions[input.date] = [{ open: "12:00", close: "15:00" }];
    catalog.destinations.push(museum);
    const run = (change: Partial<TripInput> = {}, hour = "12:00") => planTrips({ ...input, ...change }, catalog,
      { estimate: async (_, c) => c.id === "museum" ? { ...drive, durationMinutes: 115, distanceKm: 120 } : drive },
      async () => forecastAt(hour));
    const wet = await run();
    expect(wet.plans.map(p => p.id)).toEqual(["museum", place.id]);
    const replacement = wet.plans[1].backup!;
    expect(replacement).toMatchObject({ id: "museum", cost: { fuel: 1248, ticket: 400, subtotal: 2448 } });
    expect(replacement.stops[0].start).toBe("12:00");
    expect(replacement.events.at(-1)?.[0]).toBe("16:10");
    expect((await run({}, "19:00")).plans[0].id).toBe(place.id);
    expect((await run({ interests: ["nature"] })).plans[0].id).toBe(place.id);
    expect((await run({ interests: ["nature"], preferIndoors: true })).plans[0].id).toBe("museum");
    expect((await run({ budgetRubles: 2300 })).unverified[0].backup).toBeUndefined();
    expect((await run({ homeBy: "16:00" })).plans[0].backup).toBeUndefined();
    hall.schedule!.exceptions[input.date] = [];
    const alone = await run();
    expect(alone.plans).toHaveLength(1);
    expect(alone.plans[0].warnings).toHaveLength(1);
    expect(alone.plans[0].backup).toBeUndefined();
  });
});

describe("guest day", () => {
  it("separates both inclusive 15% limits and preserves mandatory constraints", async () => {
    const { catalog, place } = await fixture();
    place.parkingRubles = 0;
    place.tariffs = [{ minAge: 0, maxAge: null, rubles: 0 }];
    const run = (durationMinutes: number, subtotal: number, change: Partial<TripInput> = {}) =>
      planTrips({ ...input, budgetRubles: 5000, lunchRubles: subtotal - 1040, ...change }, catalog,
        { estimate: async () => ({ ...drive, durationMinutes, tollRubles: 0 }) }, async () => null);
    expect((await run(120, 5000)).plans[0]).toMatchObject({ balance: 0, extraMinutes: 0 });
    for (const [time, amount] of [[138, 5000], [120, 5750], [138, 5750]]) {
      const result = await run(time, amount);
      expect(result.plans).toHaveLength(0);
      expect(result.alternatives[0]).toMatchObject({ extraMinutes: time - 120, balance: 5000 - amount });
    }
    const empty = { plans: [], unverified: [], alternatives: [], unavailable: false };
    expect(await run(139, 5000)).toEqual(empty);
    expect(await run(120, 5751)).toEqual(empty);
    expect(await run(138, 5750, { radiusKm: 1 })).toEqual(empty);
    expect(await run(138, 5750, { homeBy: "14:00" })).toEqual(empty);
    expect(await run(138, 5750, { party: { adults: 1, ages: [2], pet: false, older: false } })).toEqual(empty);
    delete place.parkingRubles;
    expect((await run(120, 5000)).unverified).toHaveLength(1);
    place.schedule!.exceptions[input.date] = [];
    expect(await run(138, 5750)).toEqual(empty);
  });

  it("breaks ties on known expenses after outbound duration", async () => {
    const { catalog, group, place } = await fixture();
    for (const [id, price] of [["expensive", 500], ["cheap", 100], ["slow", 0]] as const) {
      catalog.destinations.push({ ...group, places: [{ ...place, id, parkingRubles: price }] });
    }
    catalog.destinations.shift();
    const result = await planTrips(input, catalog, { estimate: async (_, candidate) =>
      ({ ...drive, durationMinutes: candidate.id === "slow" ? 110 : 105 }) }, async () => null);
    expect(result.plans.map(p => p.id)).toEqual(["cheap", "expensive", "slow"]);
  });
  it("caps the same verified walk by pace without dropping buffers, lunch or the return", async () => {
    const { group, place } = await fixture();
    place.durationMinutes = 20;
    place.schedule!.exceptions[input.date] = [{ open: "09:00", close: "19:00" }];
    for (let i = 1; i < 8; i++) {
      group.places.push({ ...place, id: `walk-${i}`, parking: null,
        walkFrom: { placeId: group.places.at(-1)!.id, minutes: 5, returnMinutes: 20 } });
    }
    for (const [pace, count, home] of [["relaxed", 3, "16:20"], [undefined, 5, "17:40"],
      ["moderate", 5, "17:40"], ["active", 7, "19:00"]] as const) {
      const plan = buildPlan({ ...input, pace }, group, place, drive, back)!;
      expect(plan.stops).toHaveLength(count);
      expect(plan.stops[1].start).toBe("11:40");
      expect(plan.events.filter(([, label]) => label.startsWith("Обед"))).toHaveLength(1);
      expect(plan.events.at(-1)?.[0]).toBe(home);
      expect(plan.shortened).toBe(false);
    }
    expect(buildPlan({ ...input, pace: "active", homeBy: "16:20" }, group, place, drive, back)?.shortened).toBe(true);
  });
  it("counts shared fees once and retains known prices when a child fare is missing", async () => {
    const { group, place } = await fixture();
    place.minimumAge = 0;
    place.parkingRubles = 100;
    place.tariffs = [{ minAge: 18, maxAge: null, rubles: 300 }, { minAge: 0, maxAge: 5, rubles: 0 }];
    const run = (ages: number[]) => buildPlan({ ...input, budgetRubles: 5000,
      party: { adults: 2, ages, older: false, pet: false } }, group, place,
      { ...drive, tollRubles: 60 }, { ...back, tollRubles: 0 })!;
    expect(run([3, 5])).toMatchObject({ balance: 0, incomplete: false, cost: { subtotal: 5000 } });
    expect(run([3, 8])).toMatchObject({ incomplete: true, cost: { ticket: 600, subtotal: 5000 } });
    for (const budgetRubles of [0, -1, 1.5]) {
      expect(tripInput.safeParse({ ...input, date: "2099-01-01", budgetRubles }).success).toBe(false);
    }
  });
  it("uses only reachable walking links and shortens the day if any constraint fails", async () => {
    const { group, place } = await fixture();
    place.minimumAge = 0;
    const second = structuredClone(place);
    second.id = "second";
    second.parking = null;
    second.walkFrom = { placeId: place.id, minutes: 15, returnMinutes: 30 };
    second.minimumAge = 7;
    second.schedule!.exceptions[input.date] = [{ open: "12:00", close: "13:00" }];
    group.places.push(second);
    const run = (change: Partial<TripInput> = {}) => buildPlan({ ...input, ...change }, group, place, drive, back);
    expect(run()?.stops.map(s => [s.start, s.end])).toEqual([["11:00", "11:45"], ["12:15", "13:00"]]);
    expect(run()?.events.at(-1)?.[0]).toBe("16:50");
    expect(run({ homeBy: "16:49" })?.stops).toHaveLength(1);
    expect(run({ homeBy: "15:19" })).toBeUndefined();
    expect(run({ party: { adults: 1, ages: [6], pet: false, older: false } })?.stops).toHaveLength(1);
    second.bookingRequired = true;
    expect(run()?.stops).toHaveLength(1);
    second.bookingRequired = false;
    second.schedule!.exceptions[input.date] = [];
    expect(run()?.stops).toHaveLength(1);
    expect(buildPlan(input, group, place, drive, { ...back, source: "estimate" })).toBeUndefined();
  });

  it("plans the three catalog walks only on their checked date and keeps partial admission costs", async () => {
    const catalog = await loadCatalog("catalog");
    for (const slug of ["kolomna", "prioksko-terrasny", "zvenigorod"]) {
      const group = catalog.destinations.find(g => g.slug === slug)!;
      const place = group.places[0];
      const plan = buildPlan(input, group, place, drive, back)!;
      expect(plan.stops).toHaveLength(2);
      expect(plan.stops[1].id).toBe(group.places[1].id);
      if (group.slug === "prioksko-terrasny") {
        expect(plan.cost.ticket).toBe(1100);
        expect(plan.incompleteTickets).toBe(true);
      }
      expect(buildPlan({ ...input, date: "2027-01-04" }, group, place, drive, back)?.stops.length ?? 0).toBeLessThan(2);
    }
  });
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
    expect(chosen.plans.map(p => p.id).sort()).toEqual(all.plans.map(p => p.id).sort());
    expect(all.plans.map(p => p.id)).toEqual(expect.arrayContaining(["arkhangelskoe-park", "kolomna-local-history", "zvenigorod-manezh", "prioksko-terrasny-bison-trail"]));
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
    expect(buildPlan({ ...input, maxMinutes: 104 }, group, place, drive, back)?.extraMinutes).toBe(1);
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
    expect(await planTrips({ ...input, radiusKm: 1 }, catalog, routing, forecast)).toEqual({ plans: [], unverified: [], alternatives: [], unavailable: false });
    expect(routing.estimate).not.toHaveBeenCalled();
    routing.estimate.mockResolvedValueOnce({ ...drive, source: "estimate" });
    expect(await planTrips(input, catalog, routing, forecast)).toEqual({ plans: [], unverified: [], alternatives: [], unavailable: true });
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
