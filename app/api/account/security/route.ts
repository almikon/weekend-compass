import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth-guard";
import { isGoogleAuthConfigured } from "@/lib/auth";
import { getDatabase } from "@/lib/storage/client";
import { authAccounts } from "@/lib/storage/schema";
import { enforceRateLimit } from "@/lib/security/rate-limit";

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 2)}${"*".repeat(Math.max(2, Math.min(6, local.length - 2)))}@${domain}`;
}

export async function GET(request: Request) {
  const auth = await requireSession(request); if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "read", auth.session.user.id); if (limited) return limited;
  const accounts = await getDatabase().select({ providerId: authAccounts.providerId }).from(authAccounts).where(eq(authAccounts.userId, auth.session.user.id));
  return NextResponse.json({
    account: { name: auth.session.user.name, email: maskEmail(auth.session.user.email), emailVerified: auth.session.user.emailVerified, createdAt: auth.session.user.createdAt },
    hasPassword: accounts.some((account) => account.providerId === "credential"),
    googleConfigured: isGoogleAuthConfigured(),
    passkeyEnabled: process.env.AUTH_PASSKEY_ENABLED === "true",
    twoFactorAvailable: process.env.AUTH_2FA_ENABLED === "true",
    twoFactorEnabled: Boolean(auth.session.user.twoFactorEnabled),
  }, { headers: { "Cache-Control": "private, no-store" } });
}
