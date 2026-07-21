import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { DEFAULT_PROFILE_PREFERENCES, profilePreferencesSchema } from "@/lib/profile";
import { getRepositories } from "@/lib/storage";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id);
  if (limited) return limited;
  const preferences = await getRepositories().profiles.getPreferences(auth.session.user.id);
  return NextResponse.json({ preferences: preferences ?? DEFAULT_PROFILE_PREFERENCES });
}

export async function PUT(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id);
  if (limited) return limited;
  let body: unknown;
  try { body = await readJsonBody(request, 8 * 1024); }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  const parsed = profilePreferencesSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Некорректные настройки", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  const preferences = await getRepositories().profiles.savePreferences(auth.session.user.id, parsed.data);
  return NextResponse.json({ preferences });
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
  if (body?.confirmation !== "УДАЛИТЬ") return NextResponse.json({ error: "Введите УДАЛИТЬ для подтверждения" }, { status: 400 });
  await getRepositories().profiles.deleteAccount(auth.session.user.id);
  const response = NextResponse.json({ deleted: true });
  const expires = "Max-Age=0; Path=/; HttpOnly; SameSite=Lax";
  response.headers.append("Set-Cookie", `weekend-compass.session_token=; ${expires}`);
  response.headers.append("Set-Cookie", `__Secure-weekend-compass.session_token=; ${expires}; Secure`);
  return response;
}
