import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/lib/auth";
import { cloneRequestWithBodyLimit, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

function unavailable() {
  return Response.json({ error: "Авторизация пока не настроена" }, { status: 503 });
}

const handlers = isAuthConfigured() ? toNextJsHandler(getAuth()) : null;

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, "auth");
  if (limited) return limited;
  return handlers ? handlers.GET(request) : unavailable();
}

export async function POST(request: Request) {
  const limited = await enforceRateLimit(request, "auth");
  if (limited) return limited;
  if (!handlers) return unavailable();
  try {
    return handlers.POST(await cloneRequestWithBodyLimit(request, 32 * 1024));
  } catch (error) {
    if (error instanceof RequestBodyError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
