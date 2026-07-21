import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/lib/auth";

function unavailable() {
  return Response.json({ error: "Авторизация пока не настроена" }, { status: 503 });
}

export const GET = isAuthConfigured() ? toNextJsHandler(getAuth()).GET : unavailable;
export const POST = isAuthConfigured() ? toNextJsHandler(getAuth()).POST : unavailable;
