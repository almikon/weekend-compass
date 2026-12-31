import { z } from "zod";
import { paces } from "./pace";
import { assessRain, type TripForecast } from "./rain";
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
  budgetRubles: z.int().positive().optional(),
  pace: z.enum(["relaxed", "moderate", "active"]).optional(),
  preferIndoors: z.boolean().optional(),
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
  const prices = [...Array(input.party?.adults ?? 1).fill(18), ...input.party?.ages ?? []].map(price);
  const known = prices.filter(p => p != null);
  return {
    ticket: known.length ? known.reduce((sum, p) => sum + p, 0) : null,
    missing: prices.length - known.length,
  };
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
  if (schedule?.validThrough && date > schedule.validThrough) return;
  if (schedule?.exceptions[date]?.length === 0) return;
  if (visitCheck?.date === date && visitCheck.sessionStarts) {
    return visitCheck.sessionStarts.map(minutes).sort((a, b) => a - b).find(t =>
      t >= ready && (!schedule?.exceptions[date] || schedule.exceptions[date].some(slot =>
        t >= minutes(slot.open) && t + place.durationMinutes <= minutes(slot.close))));
  }
  if (!schedule) return;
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

function matchNames(input: TripInput, places: Place[]) {
  return categories.filter(c => input.interests?.includes(c.id) && places.some(p => p.categoryIds.includes(c.id))).map(c => c.name);
}

function scheduleDay(input: TripInput, group: Group, first: Place, start: number, back: RouteEstimate, fixedCost: number) {
  const finish = (place: Place, at: number) => {
    const end = at + place.durationMinutes;
    const lunch = Math.max(12 * 60, end + 15);
    const depart = lunch + 60 + (place.walkFrom?.returnMinutes ?? 15);
    return { end, lunch, depart, home: depart + back.durationMinutes };
  };
  const deadline = minutes(input.homeBy);
  const visits = [{ place: first, start, ...finish(first, start) }];
  if (visits[0].home > deadline) return;
  let spent = fixedCost + (admission(first, input).ticket ?? 0);
  const budget = input.budgetRubles ?? Infinity;
  // Keep a feasible shorter program instead of exceeding the limit for an extra stop.
  const ceiling = spent <= budget ? budget : budget * 115 / 100;
  // Only follow verified pedestrian links from the same parking site.
  while (visits.length < paces[input.pace ?? "moderate"].max) {
    const previous = visits[visits.length - 1];
    const choices = group.places.flatMap(place => {
      if (place.walkFrom?.placeId !== previous.place.id || !eligible(place, input.party)) return [];
      const at = visitStart(place, input.date, previous.end + place.walkFrom.minutes + 15);
      if (at === undefined) return [];
      const timing = finish(place, at);
      if (timing.home > deadline) return [];
      const price = admission(place, input).ticket ?? 0;
      if (spent + price > ceiling) return [];
      const score = matchNames(input, [...visits.map(v => v.place), place]).length;
      return [{ place, start: at, ...timing, score, price }];
    });
    const next = choices.sort((a, b) => b.score - a.score || a.end - b.end)[0];
    if (!next) break;
    spent += next.price;
    visits.push(next);
  }
  return visits;
}

export function buildPlan(input: TripInput, group: Group, place: Place, out: RouteEstimate, back: RouteEstimate) {
  if (out.source !== "routing-provider" || back.source !== "routing-provider") return;
  if (!place.parking || !eligible(place, input.party) || out.durationMinutes * 100 > input.maxMinutes * 115) return;
  const arrival = minutes(input.leave) + out.durationMinutes;
  const start = visitStart(place, input.date, arrival + 15);
  if (start === undefined) return;
  const people = (input.party?.adults ?? 1) + (input.party?.ages.length ?? 0);
  const lunchCost = people * input.lunchRubles;
  const fuel = Math.ceil((out.distanceKm + back.distanceKm) * 8 / 100 * 65);
  const parking = place.parkingRubles ?? null;
  const tolls = (out.tollRubles ?? 0) + (back.tollRubles ?? 0);
  const fixedCost = fuel + lunchCost + (parking ?? 0) + tolls;
  const visits = scheduleDay(input, group, place, start, back, fixedCost);
  if (!visits) return;
  const { end, lunch, depart, home } = visits[visits.length - 1];
  const stops = visits.map(({ place: p, start: at, end: until }) => ({
    id: p.id, name: p.name, entrance: p.entrance, source: p.sources[0].url,
    start: clock(at), end: clock(until), walkMinutes: p.walkFrom?.minutes, setting: p.setting,
    notes: p.walkFrom ? [p.season, p.exertion, p.weather].filter(Boolean).join(" ") : undefined,
    ...admission(p, input), matches: matchNames(input, [p]),
  }));

  const check = place.visitCheck?.date === input.date ? place.visitCheck : undefined;
  const ticket = stops.reduce<number | null>((sum, stop) =>
    stop.ticket === null ? sum : (sum ?? 0) + stop.ticket, null);
  const incompleteTolls = out.tollRubles == null || back.tollRubles == null;
  const incompleteTickets = stops.some(stop => stop.missing > 0);
  const subtotal = fixedCost + (ticket ?? 0);
  if (input.budgetRubles !== undefined && subtotal * 100 > input.budgetRubles * 115) return;
  const balance = input.budgetRubles === undefined ? null : input.budgetRubles - subtotal;
  const extraMinutes = Math.max(0, out.durationMinutes - input.maxMinutes);
  const incomplete = incompleteTickets || incompleteTolls || parking === null;
  const section: keyof typeof priority = extraMinutes || (balance !== null && balance < 0) ? "alternatives" :
    incomplete && balance !== null ? "unverified" : "plans";
  const pace = paces[input.pace ?? "moderate"];
  return {
    pace, shortened: visits.length < pace.min,
    id: place.id, name: group.destination.name, place: place.name,
    matches: matchNames(input, visits.map(v => v.place)), stops,
    incompleteTickets, incompleteTolls, parkingRubles: parking,
    tollRubles: out.tollRubles == null && back.tollRubles == null ? null : tolls,
    incomplete, balance, extraMinutes, section,
    parking: place.parking, entrance: place.entrance, source: place.sources[0].url,
    notes: check?.notes, accessibility: place.accessibility, exertion: place.exertion,
    people, children: input.party?.ages.length ? place.children : null,
    out, back,
    cost: { ticket, fuel, lunch: lunchCost, subtotal },
    events: [
      [input.leave, "Выезд из Москвы"],
      [clock(arrival), "Парковка, переход и покупка билета"],
      ...visits.flatMap(({ place: p, start: at, end: until }, i) => [
        ...(i ? [[clock(visits[i - 1].end), `Пешком ≈ ${p.walkFrom!.minutes} мин и 15 мин в запасе`]] : []),
        [clock(at), `${i + 1}. ${p.name} · до ${clock(until)}`],
      ]),
      [clock(end), "Свободное время и переход к обеду"],
      [clock(lunch), "Обед · 60 минут"],
      [clock(lunch + 60), "Возвращение к машине"],
      [clock(depart), "Обратная дорога"],
      [clock(home), "Возвращение домой"],
    ],
  };
}

type Schedule = NonNullable<ReturnType<typeof buildPlan>>;
type Option = Schedule & ReturnType<typeof assessRain>;
export type Plan = Option & { backup?: Plan; draft?: string };
const priority = { plans: 0, unverified: 1, alternatives: 2 };
function compare(a: Option, b: Option, preferIndoors: boolean) {
  const rain = Number(!!a.warnings.length) - Number(!!b.warnings.length);
  return priority[a.section] - priority[b.section] ||
    (preferIndoors && rain) || b.matches.length - a.matches.length || rain ||
    a.out.durationMinutes - b.out.durationMinutes ||
    Number(a.incomplete) - Number(b.incomplete) || a.cost.subtotal - b.cost.subtotal ||
    a.name.localeCompare(b.name, "ru");
}

export async function planTrips(input: TripInput, catalog: Catalog, routing: RoutingProvider,
  forecast: (point: Coordinates, date: string) => Promise<TripForecast | null>) {
  const candidates: { group: Group; place: Place; plan: Schedule }[] = [];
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
      if (plan) candidates.push({ group, place, plan });
    }
  }
  const rank = (a: Option, b: Option) => compare(a, b, !!input.preferIndoors);
  const evaluated = await Promise.all(candidates.map(async ({ group, place, plan }) => {
    const data = await forecast(plan.entrance, input.date).catch(() => null);
    return { group, place, data, option: { ...plan, ...assessRain(input.date, plan.stops, data) } };
  }));
  const best = new Map<Group, Plan>();
  for (const { group, option } of evaluated) {
    const previous = best.get(group);
    if (!previous || rank(option, previous) < 0) best.set(group, option);
  }
  const plans: Plan[] = [...best.values()].sort(rank);
  if (plans.some(p => p.warnings.length)) {
    // Each parking site already has its own verified outbound and return routes.
    const indoor = evaluated.flatMap(({ group, place, data, option }) => {
      if (place.setting !== "indoor") return [];
      const places = group.places.filter(p => p.setting === "indoor");
      const plan = buildPlan(input, { ...group, places }, place, option.out, option.back);
      if (!plan || plan.section === "alternatives") return [];
      const rain = assessRain(input.date, plan.stops, data);
      return rain.warnings.length ? [] : [{ group, option: { ...plan, ...rain } }];
    }).sort((a, b) => rank(a.option, b.option));
    for (const [group, plan] of best) {
      if (!plan.warnings.length) continue;
      const replacements = indoor.filter(candidate =>
        candidate.option.stops.some(stop => !plan.stops.some(s => s.id === stop.id)));
      const backup = replacements.find(candidate => candidate.group === group) ?? replacements[0];
      if (backup) plan.backup = backup.option;
    }
  }
  return {
    plans: plans.filter(p => p.section === "plans"),
    unverified: plans.filter(p => p.section === "unverified"),
    alternatives: plans.filter(p => p.section === "alternatives"),
    unavailable,
  };
}
