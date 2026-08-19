import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/lib/auth";
import { cloneRequestWithBodyLimit, RequestBodyError } from "@/lib/security/body";
import { enforceIdentifierRateLimit, enforceRateLimit } from "@/lib/security/rate-limit";
import { getOptionalSession } from "@/lib/auth";
import { requireFreshSession } from "@/lib/auth-guard";
import { queueAuthEmail } from "@/lib/email";
import { classifyAuthPath, recordAuthRequest } from "@/lib/auth-observability";

function unavailable() {
  return Response.json({ error: "Авторизация пока не настроена" }, { status: 503 });
}

const handlers = isAuthConfigured() ? toNextJsHandler(getAuth()) : null;

function authOutcome(response: Response) {
  if (response.status === 429) return "rate_limited" as const;
  if (response.status === 423) return "locked" as const;
  if (response.status === 503) return "unavailable" as const;
  return response.ok ? "success" as const : "failure" as const;
}

async function measured(request: Request, operation: () => Promise<Response>): Promise<Response> {
  const started = performance.now();
  const category = classifyAuthPath(new URL(request.url).pathname);
  try {
    const response = await operation();
    recordAuthRequest(category.operation, category.method, authOutcome(response), performance.now() - started);
    return response;
  } catch (error) {
    recordAuthRequest(category.operation, category.method, "failure", performance.now() - started);
    throw error;
  }
}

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
  return measured(request, async () => {
    const limited = await enforceRateLimit(request, authPolicy(request));
    if (limited) return limited;
    return handlers ? handlers.GET(request) : unavailable();
  });
}

export async function POST(request: Request) {
  return measured(request, async () => { try {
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
    const path = new URL(bounded.url).pathname;
    const changePassword = path.endsWith("/change-password");
    const criticalMethodChange = path.endsWith("/link-social") || path.endsWith("/unlink-account") || path.endsWith("/change-email");
    const advancedSecurityChange = path.endsWith("/passkey/generate-register-options") || path.endsWith("/passkey/verify-registration") || path.endsWith("/passkey/update-passkey") || path.endsWith("/passkey/delete-passkey") || path.endsWith("/two-factor/enable") || path.endsWith("/two-factor/disable") || path.endsWith("/two-factor/generate-backup-codes");
    if (path.endsWith("/passkey/generate-register-options") && process.env.AUTH_PASSKEY_ENABLED !== "true") return Response.json({ error: "Passkey registration is disabled", code: "FEATURE_DISABLED" }, { status: 404 });
    if (path.endsWith("/two-factor/enable") && process.env.AUTH_2FA_ENABLED !== "true") return Response.json({ error: "Two-factor setup is disabled", code: "FEATURE_DISABLED" }, { status: 404 });
    const sessionChange = path.endsWith("/revoke-session") || path.endsWith("/revoke-other-sessions");
    if (changePassword || criticalMethodChange || advancedSecurityChange) {
      const fresh = await requireFreshSession(bounded);
      if (!fresh.ok) return fresh.response;
    }
    const session = changePassword || sessionChange || advancedSecurityChange ? await getOptionalSession(bounded) : null;
    const response = await handlers.POST(bounded);
    if (changePassword && response.ok && session) queueAuthEmail({ template: "security-notification", to: session.user.email, title: "Пароль изменён — Weekend Compass", message: "Пароль вашего аккаунта был изменён. Если это были не вы, восстановите доступ и завершите все сеансы." });
    if (sessionChange && response.ok && session) queueAuthEmail({ template: "security-notification", to: session.user.email, title: "Сеанс завершён — Weekend Compass", message: "Один или несколько сеансов вашего аккаунта были завершены. Если это были не вы, измените пароль." });
    if (advancedSecurityChange && response.ok && session) queueAuthEmail({ template: "security-notification", to: session.user.email, title: "Настройки усиленной защиты изменены — Weekend Compass", message: "Ключ доступа или двухфакторная защита аккаунта были изменены. Если это были не вы, проверьте способы входа и сеансы." });
    return response;
  } catch (error) {
    if (error instanceof RequestBodyError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  } });
}
