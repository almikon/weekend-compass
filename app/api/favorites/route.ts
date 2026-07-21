import { NextResponse } from "next/server";
import { z } from "zod";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { getRepositories } from "@/lib/storage";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

const addSchema = z.object({ searchId: z.string().uuid(), destinationId: z.string().trim().min(1).max(120) }).strict();
const removeSchema = z.object({ destinationId: z.string().trim().min(1).max(120) }).strict();

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id);
  if (limited) return limited;
  return NextResponse.json({ items: await getRepositories().savedTrips.listFavorites(auth.session.user.id) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id);
  if (limited) return limited;
  let body: unknown;
  try { body = await readJsonBody(request, 4 * 1024); }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Некорректное направление" }, { status: 400 });
  const item = await getRepositories().savedTrips.addFavorite(auth.session.user.id, parsed.data.searchId, parsed.data.destinationId);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: "Направление не найдено" }, { status: 404 });
}

export async function DELETE(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id);
  if (limited) return limited;
  let body: unknown;
  try { body = await readJsonBody(request, 4 * 1024); }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  const parsed = removeSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Некорректное направление" }, { status: 400 });
  await getRepositories().savedTrips.removeFavorite(auth.session.user.id, parsed.data.destinationId);
  return NextResponse.json({ deleted: true });
}
