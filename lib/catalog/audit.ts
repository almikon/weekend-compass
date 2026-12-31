import type { Catalog } from "./schema";

const day = 86_400_000;
const reviewDays = { schedule: 30, tariffs: 90, source: 365 };
type Source = { checkedOn: string };
type Finding = {
  id: string;
  placeId?: string | null;
  unknown: string[];
  oldestCheckDays: number;
  review: string[];
};

function licenseMatches(license: string, url: string) {
  const cc = /^CC (BY(?:-SA)?) (\d\.\d)$/.exec(license);
  const path = cc ? `licenses/${cc[1].toLowerCase()}/${cc[2]}` :
    license === "CC0 1.0" ? "publicdomain/zero/1.0" : undefined;
  return path && url.replace(/\/$/, "") === `https://creativecommons.org/${path}`;
}

export function audit(catalog: Catalog, now = Date.now()) {
  const today = new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
  const findings: Finding[] = [];
  function report(id: string, sources: Source[], unknown: string[]) {
    const oldest = Math.min(...sources.map(s => Date.parse(s.checkedOn)));
    const oldestCheckDays = (Date.parse(today) - oldest) / day;
    const row: Finding = { id, unknown, oldestCheckDays, review: [] };
    if (oldestCheckDays >= reviewDays.source) row.review.push("source.due");
    findings.push(row);
    return row;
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
      const row = report(place.id, place.sources, missing);
      if (!photos.some(p => p.placeId === place.id)) missing.push("photos");
      if (place.schedule?.validThrough && today > place.schedule.validThrough) row.review.push("schedule.expired");
      else if (place.schedule && row.oldestCheckDays >= reviewDays.schedule) row.review.push("schedule.due");
      if (place.tariffs && row.oldestCheckDays >= reviewDays.tariffs) row.review.push("tariffs.due");
      if (check && check.date < today) row.review.push("visitCheck.past");
      if (check && Date.parse(today) - Date.parse(check.route.source.checkedOn) >= reviewDays.source * day) {
        row.review.push("route.source.due");
      }
    }
    for (const photo of photos) {
      const row = report(photo.id, [photo.source], []);
      row.placeId = photo.placeId;
      if (!licenseMatches(photo.license, photo.licenseUrl)) row.review.push("license.verify");
    }
  }
  return findings;
}
