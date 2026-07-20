import { NextResponse } from "next/server";
import { clientAnalyticsEventSchema } from "../../../../lib/analytics-events";
import { safeTrack } from "../../../../lib/analytics";

const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = clientAnalyticsEventSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Invalid analytics event" }, { status: 400 });
  safeTrack(parsed.data);
  return new NextResponse(null, { status: 202 });
}
