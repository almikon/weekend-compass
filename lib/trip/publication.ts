import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { CachePort } from "../cache/cache-port";
import type { Plan } from "./plan";

const day = 86400000;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const random = () => randomBytes(32).toString("base64url");
const key = (id: string) => `wc:publication:1:${hash(id)}`;
const stamp = z.iso.time({ precision: -1 });
const summary = z.strictObject({
  date: z.iso.date(), name: z.string(), home: stamp, subtotal: z.int().nonnegative(), incomplete: z.boolean(),
  stops: z.array(z.strictObject({ name: z.string(), start: stamp, end: stamp })).min(1).max(7),
});
const publication = z.strictObject({ summary, expires: z.int(), owner: z.string() });
export type PublicTrip = Pick<z.infer<typeof publication>, "summary" | "expires">;

function sign(payload: string, invitation: string, secret: string) {
  return createHmac("sha256", secret).update(`wc:publication:1:${hash(invitation)}:${payload}`).digest();
}

// Issue only from a server-generated plan. Never accept user-authored titles or routes.
export function publicationDraft(plan: Pick<Plan, "name" | "events" | "cost" | "incomplete" | "stops">,
  date: string, invitation: string, secret: string, now = Date.now()) {
  const data = summary.parse({
    date, name: plan.name, home: plan.events.at(-1)?.[0], subtotal: plan.cost.subtotal, incomplete: plan.incomplete,
    stops: plan.stops.map(({ name, start, end }) => ({ name, start, end })),
  });
  const payload = Buffer.from(JSON.stringify({ data, until: now + 3600000 })).toString("base64url");
  return `${payload}.${sign(payload, invitation, secret).toString("base64url")}`;
}

export async function publish(cache: CachePort, draft: string, invitation: string, secret: string, now = Date.now()) {
  const [payload, tag] = draft.split(".");
  if (!payload || !tag || !secret) return null;
  const signature = Buffer.from(tag, "base64url");
  if (signature.length !== 32 || !timingSafeEqual(signature, sign(payload, invitation, secret))) return null;
  const { data, until } = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (until <= now) return null;
  const id = random(), revoke = random(), expires = now + 30 * day;
  await cache.set(key(id), JSON.stringify({ summary: summary.parse(data), expires, owner: hash(revoke) }), 30 * day);
  return { id, revoke, expires };
}

export async function readPublication(cache: CachePort, id: string, now = Date.now()): Promise<PublicTrip | null> {
  const record = await cache.get(key(id));
  if (!record) return null;
  const { summary, expires } = publication.parse(JSON.parse(record));
  return expires > now ? { summary, expires } : null;
}

export async function revokePublication(cache: CachePort, id: string, revoke: string) {
  const record = await cache.get(key(id));
  if (!record) return true;
  if (publication.parse(JSON.parse(record)).owner !== hash(revoke)) return false;
  await cache.delete(key(id));
  return true;
}
