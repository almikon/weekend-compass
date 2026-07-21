import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { DEFAULT_PROFILE_PREFERENCES, profilePreferencesSchema } from "@/lib/profile";
import { getRepositories } from "@/lib/storage";

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const preferences = await getRepositories().profiles.getPreferences(auth.session.user.id);
  return NextResponse.json({ preferences: preferences ?? DEFAULT_PROFILE_PREFERENCES });
}

export async function PUT(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const parsed = profilePreferencesSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Некорректные настройки", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  const preferences = await getRepositories().profiles.savePreferences(auth.session.user.id, parsed.data);
  return NextResponse.json({ preferences });
}

export async function DELETE(request: Request) {
  const rejected = rejectCrossOriginMutation(request);
  if (rejected) return rejected;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null) as { confirmation?: unknown } | null;
  if (body?.confirmation !== "УДАЛИТЬ") return NextResponse.json({ error: "Введите УДАЛИТЬ для подтверждения" }, { status: 400 });
  await getRepositories().profiles.deleteAccount(auth.session.user.id);
  const response = NextResponse.json({ deleted: true });
  const expires = "Max-Age=0; Path=/; HttpOnly; SameSite=Lax";
  response.headers.append("Set-Cookie", `weekend-compass.session_token=; ${expires}`);
  response.headers.append("Set-Cookie", `__Secure-weekend-compass.session_token=; ${expires}; Secure`);
  return response;
}
