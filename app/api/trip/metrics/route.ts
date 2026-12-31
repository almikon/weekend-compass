import { createHmac } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { rejectCrossOriginMutation } from "@/lib/auth-guard";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getSharedCache, RedisCache } from "@/lib/cache/redis-cache";
import { inviteCookie, inviteExpiry } from "@/lib/trip/invite";
import { pilotEvent, stages } from "@/lib/trip/metrics";

async function handle(request: NextRequest) {
  const secret = process.env.PILOT_METRICS_SECRET;
  const code = request.cookies.get(inviteCookie)?.value;
  if (!secret || secret.length < 32 || (request.method === "POST" && process.env.PILOT_METRICS_ENABLED !== "true")) {
    return new NextResponse(null, { status: 404 });
  }
  const denied = rejectCrossOriginMutation(request) || await enforceRateLimit(request, "analytics");
  if (denied) return denied;
  if (!code || !inviteExpiry(code)) return new NextResponse(null, { status: 403 });
  const cache = getSharedCache();
  if (!(cache instanceof RedisCache)) return new NextResponse(null, { status: 503 });
  const participant = createHmac("sha256", secret).update(code).digest("hex");
  const key = (stage: string) => `wc:pilot:v1:${participant}:${stage}`;
  try {
    if (request.method === "DELETE") {
      await Promise.all(stages.map(stage => cache.delete(key(stage))));
    } else {
      const event = pilotEvent.safeParse(await readJsonBody(request, 128)).data;
      if (!event || request.headers.get("dnt") === "1") return new NextResponse(null, { status: 400 });
      await cache.set(key(event.stage), "1", 35 * 86400000);
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return new NextResponse(null, { status: error instanceof RequestBodyError ? error.status : 503 });
  }
}

export { handle as POST, handle as DELETE };
