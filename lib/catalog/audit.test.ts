import { expect, it } from "vitest";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { audit, loadCatalog } from "./catalog";

it("identifies incomplete source and license records before import", async () => {
  const root = await mkdtemp(join(tmpdir(), "wc-audit-"));
  try {
    await cp("lib/catalog/fixtures", root, { recursive: true });
    const group = (await loadCatalog(root)).destinations[0];
    const dir = join(root, "destinations", group.slug);
    group.places[0].sources = [];
    group.photos[0].license = "";
    await writeFile(join(dir, "places.json"), JSON.stringify(group.places));
    await writeFile(join(dir, "photos.json"), JSON.stringify(group.photos));
    await expect(loadCatalog(root)).rejects.toMatchObject({
      issues: expect.arrayContaining([
        expect.objectContaining({ path: ["destinations", 0, "places", "demo-trail", "sources"] }),
        expect.objectContaining({ path: ["destinations", 0, "photos", "demo-photo", "license"] }),
      ]),
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it("reports due dates at Moscow midnight, with inclusive schedule validity", async () => {
  const catalog = await loadCatalog("lib/catalog/fixtures");
  const place = catalog.destinations[0].places[0];
  const review = (date: string) => audit(catalog, Date.parse(date))[1].review;
  expect(review("2025-01-30T20:59Z")).toEqual([]);
  expect(review("2025-01-30T21:00Z")).toEqual(["schedule.due"]);
  expect(review("2025-04-01")).toEqual(["schedule.due", "tariffs.due"]);
  place.schedule!.validThrough = "2025-04-01";
  expect(review("2025-04-01")).not.toContain("schedule.expired");
  expect(review("2025-04-02")).toContain("schedule.expired");
  place.schedule!.validThrough = "2026-01-31";
  place.sources.forEach(s => { s.checkedOn = "2025-04-02"; });
  expect(review("2025-04-02")).toEqual([]);
});

it("links license warnings to a place and clears them after verification", async () => {
  const catalog = await loadCatalog("lib/catalog/fixtures");
  const group = catalog.destinations[0];
  const photo = group.photos[0];
  const rows = () => audit(catalog, Date.parse("2026-01-01"));
  photo.licenseUrl = "https://example.org/license";
  expect(rows()[2]).toMatchObject({ id: photo.id, placeId: group.places[0].id, review: ["source.due", "license.verify"] });
  photo.source.checkedOn = "2025-12-30";
  photo.licenseUrl = "https://creativecommons.org/licenses/by/4.0/";
  expect(rows()[2].review).toEqual([]);
  photo.placeId = null;
  expect(rows()[1].unknown).toContain("photos");
  expect(rows()[0].unknown).not.toContain("photos");
});
