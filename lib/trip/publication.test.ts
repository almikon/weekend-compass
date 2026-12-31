import { expect, it } from "vitest";
import { MemoryCache } from "../cache/cache-port";
import { loadCatalog } from "../catalog/catalog";
import { buildPlan } from "./plan";
import { publicationDraft, publish, readPublication, revokePublication } from "./publication";

it("restricts publication to verified text, a valid draft, and separate read and revoke keys", async () => {
  const cache = new MemoryCache();
  const group = (await loadCatalog("catalog")).destinations.find(g => g.slug === "kolomna")!;
  const route = { distanceKm: 100, durationMinutes: 90, source: "routing-provider" as const,
    geometry: [{ latitude: 55.77, longitude: 37.66 }] };
  const date = "2027-01-03";
  const plan = buildPlan({ date, leave: "09:00", homeBy: "20:00", maxMinutes: 120, radiusKm: 200,
    lunchRubles: 800, origin: route.geometry[0] }, group, group.places[0], route, route)!;
  const draft = publicationDraft(plan, date, "first", "test", 0);
  expect(await publish(cache, draft, "second", "test", 10)).toBeNull();
  expect(await publish(cache, "x" + draft, "first", "test", 10)).toBeNull();
  expect(await publish(cache, draft, "first", "test", 3600000)).toBeNull();
  const { id, revoke, expires } = (await publish(cache, draft, "first", "test", 10))!;
  const data = await readPublication(cache, id, 11);
  expect(data?.summary.stops).toHaveLength(2);
  expect(JSON.stringify(data)).not.toMatch(/latitude|longitude|55\.77|37\.66|geometry|first|owner|revoke|https:|people|invitation/);
  expect(await readPublication(cache, id, expires)).toBeNull();
  expect(await revokePublication(cache, id, id)).toBe(false);
  expect(await readPublication(cache, id, expires - 1)).toEqual(data);
  expect(await revokePublication(cache, id, revoke)).toBe(true);
  expect(await readPublication(cache, id, 12)).toBeNull();
});
