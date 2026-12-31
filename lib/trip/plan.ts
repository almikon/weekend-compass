import { z } from "zod";
import categories from "../../catalog/categories.json";
import type { Catalog } from "../catalog/schema";
import { haversineKm } from "../geo";
import type { Coordinates, RouteEstimate } from "../types";
import type { RoutingProvider } from "../provider-ports";

export function moscowDay(now = Date.now()) {
  return new Date(now + 3 * 3600_000).toISOString().slice(0, 10);
}

const time = z.iso.time({ precision: -1 });
const party = z.strictObject({
  adults: z.int().min(1).max(9),
  ages: z.array(z.int().min(0).max(17)).max(8),
  older: z.boolean(),
  pet: z.boolean(),
}).refine(p => p.adults + p.ages.length <= 9);
export const tripInput = z.strictObject({
  interests: z.array(z.string().refine(id => categories.some(c => c.id === id)))
    .max(categories.length).refine(ids => new Set(ids).size === ids.length).optional(),
  party: party.optional(),
  origin: z.strictObject({ latitude: z.number().min(55.1).max(56.2), longitude: z.number().min(36.8).max(38.4) }),
  date: z.iso.date().refine(d => d > moscowDay()),
  leave: time, homeBy: time,
  maxMinutes: z.int().min(1).max(360),
  radiusKm: z.int().min(1).max(300),
  lunchRubles: z.int().min(0).max(50000),
}).refine(r => r.leave < r.homeBy);

export type TripInput = z.infer<typeof tripInput>;
type Group = Catalog["destinations"][number];
type Place = Group["places"][number];
function eligible(place: Place, group: TripInput["party"]) {
  if (place.bookingRequired !== false) return false;
  if (group?.pet && place.petsAllowed !== true) return false;
  if (group?.older && (!place.accessibility || !place.exertion)) return false;
  return !group?.ages.some(age => place.minimumAge === undefined || age < place.minimumAge);
}

function admission(place: Place, input: TripInput) {
  const tariffs = place.visitCheck?.date === input.date ? place.visitCheck.tariffs : place.tariffs;
  const price = (age: number) => tariffs?.find(t =>
    t.minAge <= age && (t.maxAge === null || t.maxAge >= age))?.rubles;
  const adult = price(18);
  if (adult == null) return null;
  let total = adult * (input.party?.adults ?? 1);
  for (const age of input.party?.ages ?? []) {
    const child = price(age);
    if (child == null) return null;
    total += child;
  }
  return total;
}
const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
function minutes(value: string) {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}
function clock(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function visitStart(place: Place, date: string, ready: number) {
  const { schedule, visitCheck } = place;
  if (visitCheck?.date === date && visitCheck.sessionStarts) {
    return visitCheck.sessionStarts.map(minutes).sort((a, b) => a - b).find(t => t >= ready);
  }
  if (!schedule || (schedule.validThrough && date > schedule.validThrough)) return;
  const day = new Date(date);
  const weekday = weekdays[day.getUTCDay()];
  const lastFriday = schedule.lastFridayClosed && weekday === "fri"
    && new Date(day.getTime() + 7 * 86400000).getUTCMonth() !== day.getUTCMonth();
  const hours = schedule.exceptions[date] ?? (lastFriday ? [] : schedule.week[weekday]);
  for (const slot of hours) {
    const start = Math.max(ready, minutes(slot.open));
    if (start + Math.max(place.durationMinutes, schedule.ticketOfficeLeadMinutes ?? 0) <= minutes(slot.close)) return start;
  }
}

export function buildPlan(input: TripInput, group: Group, place: Place, out: RouteEstimate, back: RouteEstimate) {
  if (!place.parking || !eligible(place, input.party) || out.durationMinutes > input.maxMinutes) return;
  const arrival = minutes(input.leave) + out.durationMinutes;
  const start = visitStart(place, input.date, arrival + 15);
  if (start === undefined) return;
  const end = start + place.durationMinutes;
  const lunch = Math.max(12 * 60, end + 15);
  const depart = lunch + 60 + 15;
  const home = depart + back.durationMinutes;
  if (home > minutes(input.homeBy)) return;

  const check = place.visitCheck?.date === input.date ? place.visitCheck : undefined;
  const ticket = admission(place, input);
  const people = (input.party?.adults ?? 1) + (input.party?.ages.length ?? 0);
  const lunchCost = people * input.lunchRubles;
  const fuel = Math.ceil((out.distanceKm + back.distanceKm) * 8 / 100 * 65);
  return {
    id: place.id, name: group.destination.name, place: place.name,
    matches: categories.filter(c => input.interests?.includes(c.id) && place.categoryIds.includes(c.id)).map(c => c.name),
    parking: place.parking, entrance: place.entrance, source: place.sources[0].url,
    notes: check?.notes, accessibility: place.accessibility, exertion: place.exertion,
    people, children: input.party?.ages.length ? place.children : null,
    out, back, weather: null as string | null,
    cost: { ticket, fuel, lunch: lunchCost, subtotal: fuel + lunchCost + (ticket ?? 0) },
    events: [
      [input.leave, "Выезд из Москвы"],
      [clock(arrival), "Парковка, переход и покупка билета"],
      [clock(start), place.name],
      [clock(end), "Свободное время и переход к обеду"],
      [clock(lunch), "Обед · 60 минут"],
      [clock(lunch + 60), "Возвращение к машине"],
      [clock(depart), "Обратная дорога"],
      [clock(home), "Возвращение домой"],
    ],
  };
}

export type Plan = NonNullable<ReturnType<typeof buildPlan>>;
export async function planTrips(input: TripInput, catalog: Catalog, routing: RoutingProvider,
  forecast: (point: Coordinates, date: string) => Promise<string | null>) {
  const plans: Plan[] = [];
  let unavailable = false;
  for (const group of catalog.destinations) {
    for (const place of group.places) {
      if (!place.parking || !eligible(place, input.party) || visitStart(place, input.date, minutes(input.leave) + 15) === undefined) continue;
      const distanceKm = haversineKm(input.origin, place.parking);
      if (distanceKm > input.radiusKm) continue;
      const candidate = { id: place.id, name: place.name, distanceKm, source: "live" as const };
      const [out, back] = await Promise.all([
        routing.estimate(input.origin, { ...candidate, ...place.parking }),
        routing.estimate(place.parking, { ...candidate, ...input.origin }),
      ]);
      if (out.source !== "routing-provider" || back.source !== "routing-provider") {
        unavailable = true;
        continue;
      }
      const plan = buildPlan(input, group, place, out, back);
      if (plan) {
        plans.push(plan);
        break;
      }
    }
  }
  await Promise.all(plans.map(async plan => {
    plan.weather = await forecast(plan.entrance, input.date).catch(() => null);
  }));
  return { plans: plans.sort((a, b) => b.matches.length - a.matches.length || a.out.durationMinutes - b.out.durationMinutes), unavailable };
}
