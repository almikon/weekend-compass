import { NextResponse } from "next/server";
import { getOptionalSession, isAuthConfigured } from "./auth";

export async function requireSession(request: Request) {
  const session = await getOptionalSession(request);
  if (!session) return { ok: false, response: NextResponse.json({ error: isAuthConfigured() ? "Требуется вход" : "Авторизация не настроена" }, { status: 401 }) } as const;
  return { ok: true, session } as const;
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
