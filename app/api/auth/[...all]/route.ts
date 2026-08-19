import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/lib/auth";
import { cloneRequestWithBodyLimit, RequestBodyError } from "@/lib/security/body";
import { enforceIdentifierRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";

function unavailable() {
  return Response.json({ error: "Авторизация пока не настроена" }, { status: 503 });
}

const handlers = isAuthConfigured() ? toNextJsHandler(getAuth()) : null;

function authPolicy(request: Request) {
  const path = new URL(request.url).pathname;
  if (path.endsWith("/sign-in/email")) return "authSignIn" as const;
  if (path.endsWith("/sign-up/email")) return "authSignUp" as const;
  if (path.endsWith("/send-verification-email")) return "authVerifyResend" as const;
  if (path.endsWith("/request-password-reset")) return "authPasswordResetRequest" as const;
  if (path.endsWith("/reset-password")) return "authPasswordResetComplete" as const;
  return "auth" as const;
}

export async function GET(request: Request) {
  const limited = await enforceRateLimit(request, authPolicy(request));
  if (limited) return limited;
  return handlers ? handlers.GET(request) : unavailable();
}

export async function POST(request: Request) {
  try {
    const bounded = await cloneRequestWithBodyLimit(request, 32 * 1024);
    const policy = authPolicy(bounded);
    const limited = await enforceRateLimit(bounded, policy);
    if (limited) return limited;
    if (["authSignIn", "authSignUp", "authVerifyResend", "authPasswordResetRequest"].includes(policy)) {
      const body = await bounded.clone().json().catch(() => null) as { email?: unknown } | null;
      if (typeof body?.email === "string") {
        const identityLimited = await enforceIdentifierRateLimit(bounded, policy, body.email);
        if (identityLimited) return identityLimited;
      }
    }
    if (!handlers) return unavailable();
    return handlers.POST(bounded);
  } catch (error) {
    if (error instanceof RequestBodyError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
