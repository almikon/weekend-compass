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
  const result = catalogSchema.safeParse({ categories, destinations });
  if (!result.success) {
    // Keep the strict parser, but identify the record even when required metadata is missing.
    for (const issue of result.error.issues) {
      const [root, index, kind, item] = issue.path;
      if (root !== "destinations" || typeof index !== "number") continue;
      const group = destinations[index];
      if (!group || (kind !== "places" && kind !== "photos")) continue;
      const list = group[kind];
      if (!Array.isArray(list) || typeof item !== "number") continue;
      const id = list[item]?.id;
      if (typeof id === "string" && /^[a-z0-9-]{1,100}$/.test(id)) issue.path[3] = id;
    }
    throw result.error;
  }
  return result.data;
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

export { audit } from "./audit";
