import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCOUNT_FUNNEL_EVENTS, recordAccountFunnelEvent } from "@/lib/auth-observability";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const schema = z.object({ event: z.enum(ACCOUNT_FUNNEL_EVENTS) }).strict();

export async function POST(request: Request) {
  if (request.headers.get("x-analytics-consent") !== "granted") return new NextResponse(null, { status: 204 });
  const limited = await enforceRateLimit(request, "analytics");
  if (limited) return limited;
  try {
    const parsed = schema.safeParse(await readJsonBody(request, 1024));
    if (!parsed.success) return NextResponse.json({ error: "Invalid event" }, { status: 400 });
    recordAccountFunnelEvent(parsed.data.event);
    return new NextResponse(null, { status: 202 });
  } catch (error) {
    return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
}
