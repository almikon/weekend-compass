import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id);
  if (limited) return limited;
  const url = new URL(request.url);
  const requestedLimit = Number(url.searchParams.get("limit") ?? 20);
  const limit = Number.isInteger(requestedLimit) ? requestedLimit : 20;
  const result = await getRepositories().savedTrips.listHistory(auth.session.user.id, url.searchParams.get("cursor") ?? undefined, limit);
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id);
  if (limited) return limited;
  let body: { confirmation?: unknown } | null;
  try { body = await readJsonBody(request, 1024) as { confirmation?: unknown } | null; }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  if (body?.confirmation !== "ОЧИСТИТЬ") return NextResponse.json({ error: "Подтвердите очистку истории" }, { status: 400 });
  return NextResponse.json({ deleted: await getRepositories().savedTrips.clearHistory(auth.session.user.id) });
}
