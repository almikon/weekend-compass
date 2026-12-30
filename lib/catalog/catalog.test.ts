import { describe, expect, it } from "vitest";
import { audit, loadCatalog, stats } from "./catalog";
import { catalogSchema, type Catalog } from "./schema";

const fixture = () => loadCatalog("lib/catalog/fixtures");

describe("catalog", () => {
  it("validates the tracked catalog", async () => {
    expect((await loadCatalog("catalog")).categories.length).toBeGreaterThan(0);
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
