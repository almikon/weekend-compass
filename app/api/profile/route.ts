import { NextResponse } from "next/server";
import { rejectCrossOriginMutation, requireFreshSession, requireSession } from "@/lib/auth-guard";
import { getAuth } from "@/lib/auth";
import { DEFAULT_PROFILE_PREFERENCES, profilePreferencesSchema } from "@/lib/profile";
import { getRepositories } from "@/lib/storage";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { queueAuthEmail } from "@/lib/email";
import { recordAuthRequest } from "@/lib/auth-observability";

export async function GET(request: Request) {
  const auth = await requireFreshSession(request);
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
  const auth = await requireFreshSession(request);
  if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id);
  if (limited) return limited;
  let body: { confirmation?: unknown } | null;
  try { body = await readJsonBody(request, 1024) as { confirmation?: unknown } | null; }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  if (body?.confirmation !== "УДАЛИТЬ") return NextResponse.json({ error: "Введите УДАЛИТЬ для подтверждения" }, { status: 400 });
  const started = performance.now();
  let signedOut: Response;
  try {
    signedOut = await getAuth().api.signOut({ headers: request.headers, asResponse: true });
    const deleted = await getRepositories().profiles.deleteAccount(auth.session.user.id);
    if (!deleted) throw new Error("Account deletion did not delete an identity row");
    queueAuthEmail({ template: "security-notification", to: auth.session.user.email, title: "Аккаунт удалён — Weekend Compass", message: "Ваш аккаунт Weekend Compass был удалён. Если это были не вы, обратитесь в поддержку." });
    recordAuthRequest("account_delete", "session", "success", performance.now() - started);
  } catch (error) {
    recordAuthRequest("account_delete", "session", "failure", performance.now() - started);
    throw error;
  }
  const response = NextResponse.json({ deleted: true });
  for (const cookie of signedOut.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
}
