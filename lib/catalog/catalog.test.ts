import { describe, expect, it } from "vitest";
import { audit, loadCatalog, stats } from "./catalog";
import { catalogSchema, type Catalog } from "./schema";

const fixture = () => loadCatalog("lib/catalog/fixtures");

describe("catalog", () => {
  it("validates the tracked catalog", async () => {
    const catalog = await loadCatalog("catalog");
    for (const id of ["kolomna", "zvenigorod", "prioksko-terrasny"]) {
      const group = catalog.destinations.find(g => g.destination.id === id);
      expect(group?.photos.length).toBeGreaterThan(0);
      expect(group?.places.some(p => p.visitCheck && (p.schedule || p.visitCheck.sessionStarts))).toBe(true);
    }
  });

  it("accepts public .рф sources in both Unicode and punycode", async () => {
    const catalog = await fixture();
    for (const url of ["https://пример.рф/", "https://xn--e1afmkfd.xn--p1ai/"]) {
      catalog.destinations[0].destination.sources[0].url = url;
      expect(catalogSchema.safeParse(catalog).success).toBe(true);
    }
  });

  it.each([
    ["kolomna", "kolomna-local-history", "kolomna-donskoy", 690, 1002],
    ["zvenigorod", "zvenigorod-manezh", "zvenigorod-chekhov", 630, 902],
    ["prioksko-terrasny", "prioksko-terrasny-bison-trail", "prioksko-terrasny-wooden-bison", 660, 986],
  ] as const)("fits both stops on the reference day in %s", async (id, firstId, secondId, start, home) => {
    const day = "2027-01-03";
    const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
    const group = (await loadCatalog("catalog")).destinations.find(g => g.destination.id === id)!;
    const first = group.places.find(p => p.id === firstId)!;
    const second = group.places.find(p => p.id === secondId)!;
    const check = first.visitCheck!;
    expect(check.date).toBe(day);
    expect(540 + check.route.outboundMinutes + 15).toBeLessThanOrEqual(start);
    if (check.sessionStarts) expect(check.sessionStarts.map(minutes)).toContain(start);
    else expect((first.schedule!.exceptions[day] ?? first.schedule!.week.sun).some(slot =>
      minutes(slot.open) <= start && start + first.durationMinutes <= minutes(slot.close))).toBe(true);
    const walkStart = start + first.durationMinutes + 30;
    const end = walkStart + second.durationMinutes;
    expect(second.parking).toBeNull();
    expect(second.schedule!.exceptions[day].some(slot =>
      minutes(slot.open) <= walkStart && end <= minutes(slot.close))).toBe(true);
    expect(end + 15 + 60 + 30 + check.route.returnMinutes).toBe(home);
    expect(home).toBeLessThanOrEqual(20 * 60);
  });

  it("requires a parking point for a reference drive and valid local session times", async () => {
    const catalog = await fixture();
    const place = catalog.destinations[0].places[0];
    place.visitCheck = {
      date: "2027-01-03", notes: "Test", tariffs: null, advertisedFromRubles: 200,
      route: {
        publicOrigin: place.entrance, source: place.sources[0], provider: "osrm",
        target: "parking", outboundMinutes: 65, returnMinutes: 70,
      },
      sessionStarts: ["11:00"],
    };
    expect(catalogSchema.safeParse(catalog).success).toBe(false);
    place.parking = place.entrance;
    expect(catalogSchema.safeParse(catalog).success).toBe(true);
    expect(audit(catalog)[1].unknown).toContain("visitCheck.tariffs");
    place.visitCheck.sessionStarts = ["26:00"];
    expect(catalogSchema.safeParse(catalog).success).toBe(false);
  });

  it("reports missing information independently of free admission", async () => {
    const catalog = await fixture();
    expect(stats(catalog)).toEqual({ destinations: 1, places: 1, photos: 1, placesByCategory: { nature: 1 } });
    const report = () => audit(catalog, Date.parse("2025-01-03"))[1];
    expect(report().oldestCheckDays).toBe(2);
    expect(report().unknown).toContain("tariffs.rubles");
    catalog.destinations[0].places[0].tariffs!.pop();
    expect(report().unknown).not.toContain("tariffs.rubles");
  });

  type Group = Catalog["destinations"][number];
  const invalid: Record<string, (g: Group) => void> = {
    "duplicate place": g => g.places.push(g.places[0]),
    "duplicate category link": g => g.places[0].categoryIds.push("nature"),
    "unknown category": g => g.places[0].categoryIds.push("missing"),
    "unknown photo target": g => g.photos[0].placeId = "missing",
    "missing license": g => g.photos[0].license = " ",
    "unsafe URL": g => g.photos[0].original = "file:///photo",
    "malformed URL": g => g.photos[0].source.url = "invalid",
    "single label host": g => g.photos[0].source.url = "https://localhost/",
    "credentials in URL": g => g.photos[0].source.url = "https://user@example.org/",
    "future verification": g => g.destination.sources[0].checkedOn = "2999-01-01",
    "invalid date": g => g.destination.sources[0].checkedOn = "2025-02-29",
    "reversed hours": g => g.places[0].schedule!.week.sat[0].close = "09:00",
    "negative price": g => g.places[0].tariffs![0].rubles = -1,
    "invalid entrance": g => g.places[0].entrance.latitude = 91,
  };
  for (const [name, change] of Object.entries(invalid)) {
    it(`rejects ${name}`, async () => {
      const catalog = await fixture();
      change(catalog.destinations[0]);
      expect(catalogSchema.safeParse(catalog).success).toBe(false);
    });
  }
});
