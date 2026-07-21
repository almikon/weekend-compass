import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function DELETE(request: Request, context: { params: Promise<{ searchId: string }> }) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id);
  if (limited) return limited;
  const { searchId } = await context.params;
  if (!z.string().uuid().safeParse(searchId).success) return NextResponse.json({ error: "Поиск не найден" }, { status: 404 });
  const deleted = await getRepositories().savedTrips.deleteHistory(auth.session.user.id, searchId);
  return deleted ? NextResponse.json({ deleted: true }) : NextResponse.json({ error: "Поиск не найден" }, { status: 404 });
}
