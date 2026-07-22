import { NextResponse } from "next/server";
import { clientAnalyticsEventSchema } from "../../../../lib/analytics-events";
import { safeTrack } from "../../../../lib/analytics";
import { rejectCrossOriginMutation } from "../../../../lib/auth-guard";
import { readJsonBody, RequestBodyError } from "../../../../lib/security/body";
import { enforceRateLimit } from "../../../../lib/security/rate-limit";

const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }
  const originRejection = rejectCrossOriginMutation(request);
  if (originRejection) return originRejection;
  const limited = await enforceRateLimit(request, "analytics");
  if (limited) return limited;
  let input: unknown;
  try {
    input = await readJsonBody(request, MAX_BODY_BYTES);
  } catch (error) {
    if (error instanceof RequestBodyError) return NextResponse.json({ error: error.message }, { status: error.status });
    throw error;
  }
  const parsed = clientAnalyticsEventSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Invalid analytics event" }, { status: 400 });
  await safeTrack(parsed.data);
  return new NextResponse(null, { status: 202 });
}
