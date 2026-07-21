import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";
import { z } from "zod";

export async function GET(request: Request, context: { params: Promise<{ searchId: string }> }) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { searchId } = await context.params;
  if (!z.string().uuid().safeParse(searchId).success) return NextResponse.json({ error: "Поиск не найден или его параметры устарели" }, { status: 404 });
  const searchRequest = await getRepositories().savedTrips.getRepeatRequest(auth.session.user.id, searchId);
  return searchRequest
    ? NextResponse.json({ searchRequest }, { headers: { "Cache-Control": "private, no-store" } })
    : NextResponse.json({ error: "Поиск не найден или его параметры устарели" }, { status: 404 });
}
