import { NextResponse } from "next/server";
import { getOptionalSession, isAuthConfigured } from "./auth";
import { cookieValue, FRESH_AUTH_COOKIE, isFreshAuthValue } from "./fresh-session";

export async function requireSession(request: Request) {
  const session = await getOptionalSession(request);
  if (!session) return { ok: false, response: NextResponse.json({ error: isAuthConfigured() ? "Требуется вход" : "Авторизация не настроена" }, { status: 401 }) } as const;
  return { ok: true, session } as const;
}

export async function requireFreshSession(request: Request, maxAgeSeconds = Number(process.env.AUTH_FRESH_SESSION_MAX_AGE_SECONDS) || 600) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth;
  const createdAt = new Date(auth.session.session.createdAt).getTime();
  const freshBySession = Number.isFinite(createdAt) && Date.now() - createdAt <= maxAgeSeconds * 1_000;
  const proof = cookieValue(request, FRESH_AUTH_COOKIE);
  const freshByProof = isFreshAuthValue(proof, auth.session.session.token, maxAgeSeconds);
  if (!freshBySession && !freshByProof) return { ok: false, response: NextResponse.json({ error: "Требуется повторный вход", code: "REAUTH_REQUIRED" }, { status: 401 }) } as const;
  return auth;
}

export function rejectCrossOriginMutation(request: Request): NextResponse | null {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) return null;
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return NextResponse.json({ error: "Ожидается application/json" }, { status: 415 });
  }
  const origin = request.headers.get("origin");
  if (!origin) return process.env.NODE_ENV === "production" ? NextResponse.json({ error: "Origin обязателен" }, { status: 403 }) : null;
  const allowed = [process.env.BETTER_AUTH_URL, process.env.NEXT_PUBLIC_APP_URL]
    .filter((value): value is string => Boolean(value))
    .map((value) => new URL(value).origin);
  if (process.env.NODE_ENV !== "production") allowed.push("http://localhost:3000");
  return allowed.includes(origin) ? null : NextResponse.json({ error: "Недоверенный источник запроса" }, { status: 403 });
}
