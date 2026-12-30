import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import type { AppDatabase } from "../storage/client";
import { catalogSnapshot } from "../storage/schema";
import { catalogSchema, type Catalog } from "./schema";

export class CatalogError extends Error {}

async function json(root: string, file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(join(root, file), "utf8"));
  } catch {
    throw new CatalogError(`Cannot read JSON: ${file}`);
  }
}

export async function loadCatalog(root: string): Promise<Catalog> {
  const categories = await json(root, "categories.json");
  const entries = await readdir(join(root, "destinations"), { withFileTypes: true });
  const destinations = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name, "en"))) {
    if (entry.name === ".gitkeep" && entry.isFile()) continue;
    if (!entry.isDirectory()) throw new CatalogError("Expected destination directories");
    const slug = entry.name;
    const dir = `destinations/${slug}`;
    destinations.push({
      slug,
      destination: await json(root, `${dir}/destination.json`),
      places: await json(root, `${dir}/places.json`),
      photos: await json(root, `${dir}/photos.json`),
    });
  }
  return catalogSchema.parse({ categories, destinations });
}

export function digest(catalog: Catalog) {
  return createHash("sha256").update(JSON.stringify(catalog)).digest("hex");
}

export async function importCatalog(db: AppDatabase, input: unknown) {
  const data = catalogSchema.parse(input);
  if (!data.destinations.length) throw new CatalogError("Refusing to import an empty catalog");
  const version = digest(data);
  return db.transaction(async tx => {
    const rows = await tx.insert(catalogSnapshot).values({ digest: version, data })
      .onConflictDoUpdate({
        target: catalogSnapshot.id,
        set: { digest: version, data, importedAt: sql`clock_timestamp()` },
        setWhere: sql`${catalogSnapshot.digest} <> ${version}`,
      }).returning({ id: catalogSnapshot.id });
    return { version, changed: rows.length > 0 };
  });
}

export function stats({ categories, destinations }: Catalog) {
  const places = destinations.flatMap(g => g.places);
  return {
    destinations: destinations.length, places: places.length,
    photos: destinations.reduce((n, g) => n + g.photos.length, 0),
    placesByCategory: Object.fromEntries(categories.map(c =>
      [c.id, places.filter(p => p.categoryIds.includes(c.id)).length])),
  };
}

export function audit(catalog: Catalog, now = Date.now()) {
  const findings: { id: string; unknown: string[]; oldestCheckDays: number }[] = [];
  function report(id: string, sources: { checkedOn: string }[], unknown: string[]) {
    const oldest = Math.min(...sources.map(s => Date.parse(s.checkedOn)));
    findings.push({ id, unknown, oldestCheckDays: Math.floor((now - oldest) / 86400000) });
  }
  for (const { destination, places, photos } of catalog.destinations) {
    report(destination.id, destination.sources, photos.length ? [] : ["photos"]);
    for (const place of places) {
      const missing = Object.entries(place).filter(([, v]) => v === null).map(([k]) => k);
      if (place.tariffs?.some(t => t.rubles === null)) missing.push("tariffs.rubles");
      const check = place.visitCheck;
      if (check && (!check.tariffs || check.tariffs.some(t => t.rubles === null))) {
        missing.push("visitCheck.tariffs");
      }
      report(place.id, check ? [...place.sources, check.route.source] : place.sources, missing);
    }
    for (const photo of photos) report(photo.id, [photo.source], []);
  }
  return findings;
}
