import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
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
  const body = await request.json().catch(() => null) as { confirmation?: unknown } | null;
  if (body?.confirmation !== "ОЧИСТИТЬ") return NextResponse.json({ error: "Подтвердите очистку истории" }, { status: 400 });
  return NextResponse.json({ deleted: await getRepositories().savedTrips.clearHistory(auth.session.user.id) });
}
