import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { rejectCrossOriginMutation, requireSession } from "@/lib/auth-guard";
import { createFreshAuthValue, FRESH_AUTH_COOKIE } from "@/lib/fresh-session";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const rejected = rejectCrossOriginMutation(request); if (rejected) return rejected;
  const auth = await requireSession(request); if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "authSignIn", auth.session.user.id); if (limited) return limited;
  let body: { password?: unknown };
  try { body = await readJsonBody(request, 2_048) as { password?: unknown }; }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (typeof body.password !== "string") return NextResponse.json({ error: "Пароль обязателен" }, { status: 400 });
  try { await getAuth().api.verifyPassword({ headers: request.headers, body: { password: body.password } }); }
  catch { return NextResponse.json({ error: "Не удалось подтвердить личность", code: "INVALID_PASSWORD" }, { status: 401 }); }
  const response = NextResponse.json({ verified: true });
  response.cookies.set(FRESH_AUTH_COOKIE, createFreshAuthValue(auth.session.session.token), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 600 });
  return response;
}
