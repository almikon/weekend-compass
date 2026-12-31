import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rejectCrossOriginMutation } from "@/lib/auth-guard";
import { getSharedCache, RedisCache } from "@/lib/cache/redis-cache";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { inviteCookie, inviteExpiry } from "@/lib/trip/invite";
import { publish, readPublication, revokePublication } from "@/lib/trip/publication";

const token = z.string().regex(/^[\w-]{43}$/);
const action = z.union([
  z.strictObject({ draft: z.string().regex(/^[\w-]+\.[\w-]{43}$/) }),
  z.strictObject({ id: token, revoke: token }),
  z.strictObject({ id: token }),
]);
const reply = (status: number, data: unknown = null) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" } });

export async function POST(request: NextRequest) {
  const denied = rejectCrossOriginMutation(request) || await enforceRateLimit(request, "read");
  if (denied) return denied;
  try {
    const body = action.safeParse(await readJsonBody(request, 16384)).data;
    if (!body) return reply(400);
    const cache = getSharedCache();
    if ("draft" in body) {
      const invitation = request.cookies.get(inviteCookie)?.value;
      if (!invitation || !inviteExpiry(invitation)) return reply(403);
      const limit = await enforceRateLimit(request, "account");
      if (limit) return limit;
      const secret = process.env.BETTER_AUTH_SECRET;
      if (!secret || !(cache instanceof RedisCache)) return reply(503);
      const result = await publish(cache, body.draft, invitation, secret);
      return result ? reply(201, result) : reply(403);
    }
    if (!(cache instanceof RedisCache)) return reply(503);
    if ("revoke" in body) return reply(await revokePublication(cache, body.id, body.revoke) ? 200 : 403);
    const data = await readPublication(cache, body.id);
    return reply(data ? 200 : 404, data);
  } catch (error) {
    return reply(error instanceof RequestBodyError ? error.status : 503);
  }
}
