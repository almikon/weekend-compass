import { z } from "zod";

const id = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text = z.string().trim().min(1);
// URL normalizes internationalized hosts to ASCII. z.httpUrl() excludes punycode TLDs.
const domain = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{1,58}[a-z0-9])$/;
const url = z.url({ protocol: /^https?$/, hostname: domain }).refine(value => {
  const parsed = URL.parse(value);
  return parsed !== null && !parsed.username && !parsed.password;
});
const source = z.strictObject({
  url,
  checkedOn: z.iso.date().refine(date => date <= new Date().toISOString().slice(0, 10), "Future date"),
});
const point = z.strictObject({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const named = { id, name: text };
const verified = { ...named, sources: z.array(source).min(1) };
const category = z.strictObject(named);
const destination = z.strictObject({ ...verified, kind: text });
const hours = z.array(z.strictObject({
  open: z.iso.time({ precision: -1 }),
  close: z.iso.time({ precision: -1 }),
}).refine(slot => slot.open < slot.close, "Invalid opening interval"));
const schedule = z.strictObject({
  week: z.record(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), hours),
  exceptions: z.record(z.iso.date(), hours),
  validThrough: z.iso.date().optional(),
  lastFridayClosed: z.boolean().optional(),
  ticketOfficeLeadMinutes: z.int().nonnegative().optional(),
});
const tariff = z.strictObject({
  minAge: z.int().nonnegative(),
  maxAge: z.int().nonnegative().nullable(),
  rubles: z.int().nonnegative().nullable(),
}).refine(t => t.maxAge === null || t.maxAge >= t.minAge, "Invalid age range");
// Evidence for one public reference trip. Never use as a live route or a recurring price.
const visitCheck = z.strictObject({
  date: z.iso.date(),
  route: z.strictObject({
    provider: z.literal("osrm"), source, publicOrigin: point, target: z.literal("parking").default("parking"),
    outboundMinutes: z.int().positive(), returnMinutes: z.int().positive(),
  }),
  sessionStarts: z.array(z.iso.time({ precision: -1 })).min(1).optional(),
  tariffs: z.array(tariff).min(1).nullable(),
  advertisedFromRubles: z.int().nonnegative().optional(),
  notes: text,
});
const place = z.strictObject({
  ...verified,
  visitCheck: visitCheck.optional(),
  categoryIds: z.array(id).min(1),
  entrance: point,
  parking: point.nullable(),
  parkingRubles: z.int().nonnegative().optional(),
  walkFrom: z.strictObject({
    placeId: id,
    minutes: z.int().positive().max(180),
    returnMinutes: z.int().positive().max(180),
  }).optional(),
  schedule: schedule.nullable(),
  bookingRequired: z.boolean().nullable(),
  durationMinutes: z.int().positive().max(1440),
  season: text.nullable(),
  weather: text.nullable(),
  setting: z.enum(["indoor", "outdoor"]).optional(),
  tariffs: z.array(tariff).min(1).nullable(),
  children: text.nullable(),
  minimumAge: z.int().min(0).max(18).optional(),
  petsAllowed: z.boolean().optional(),
  pets: text.nullable(),
  accessibility: text.nullable(),
  exertion: text.nullable(),
}).refine(p => !p.visitCheck || p.parking !== null, "Reference route requires a parking point");
const photo = z.strictObject({
  id, placeId: id.nullable(), original: url, author: text, license: text,
  licenseUrl: url, attribution: text, changes: text, source,
});
const group = z.strictObject({
  slug: id, destination, places: z.array(place).min(1), photos: z.array(photo),
});

export const catalogSchema = z.strictObject({
  categories: z.array(category).min(1),
  destinations: z.array(group),
}).superRefine((catalog, ctx) => {
  type Path = (string | number)[];
  const issue = (path: Path, message: string) => ctx.addIssue({ code: "custom", path, message });
  function unique(set: Set<string>, value: string, path: Path) {
    if (set.has(value)) issue(path, "Duplicate identifier");
    set.add(value);
  }
  const categories = new Set<string>();
  const destinations = new Set<string>();
  const slugs = new Set<string>();
  const places = new Set<string>();
  const photos = new Set<string>();
  catalog.categories.forEach((c, i) => unique(categories, c.id, ["categories", i, "id"]));
  catalog.destinations.forEach((g, i) => {
    const base = ["destinations", i];
    unique(slugs, g.slug, [...base, "slug"]);
    unique(destinations, g.destination.id, [...base, "destination", "id"]);
    g.places.forEach((p, j) => {
      const path = [...base, "places", j];
      unique(places, p.id, [...path, "id"]);
      if (p.walkFrom && (p.parking || !g.places.slice(0, j).some(prev => prev.id === p.walkFrom?.placeId && (prev.parking || prev.walkFrom)))) {
        issue([...path, "walkFrom"], "Walk needs an earlier connected place and no separate parking");
      }
      const seen = new Set<string>();
      p.categoryIds.forEach((key, k) => {
        const ref = [...path, "categoryIds", k];
        unique(seen, key, ref);
        if (!categories.has(key)) issue(ref, "Unknown category");
      });
    });
    g.photos.forEach((p, j) => {
      const path = [...base, "photos", j];
      unique(photos, p.id, [...path, "id"]);
      if (p.placeId !== null && !g.places.some(place => place.id === p.placeId)) {
        issue([...path, "placeId"], "Unknown place in destination");
      }
    });
  });
});

export type Catalog = z.infer<typeof catalogSchema>;
