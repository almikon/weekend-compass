import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { rejectCrossOriginMutation, requireFreshSession } from "@/lib/auth-guard";
import { queueAuthEmail } from "@/lib/email";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getDatabase } from "@/lib/storage/client";
import { authAccounts } from "@/lib/storage/schema";
import { selectOwnedUnlinkMethod } from "@/lib/login-methods";

export async function POST(request: Request) {
  const rejected = rejectCrossOriginMutation(request); if (rejected) return rejected;
  const auth = await requireFreshSession(request); if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id); if (limited) return limited;
  let body: { accountRecordId?: unknown };
  try { body = await readJsonBody(request, 2_048) as typeof body; }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (typeof body.accountRecordId !== "string") return NextResponse.json({ error: "Некорректный способ входа" }, { status: 400 });
  const accounts = await getDatabase().select({ id: authAccounts.id, providerId: authAccounts.providerId, accountId: authAccounts.accountId }).from(authAccounts).where(eq(authAccounts.userId, auth.session.user.id));
  const selected = selectOwnedUnlinkMethod(accounts, body.accountRecordId);
  if (accounts.length <= 1) return NextResponse.json({ error: "Нельзя удалить последний способ входа", code: "LAST_LOGIN_METHOD" }, { status: 400 });
  if (!selected) return NextResponse.json({ error: "Способ входа не найден", code: "ACCOUNT_NOT_FOUND" }, { status: 404 });
  const stillOwned = await getDatabase().select({ id: authAccounts.id }).from(authAccounts).where(and(eq(authAccounts.id, selected.id), eq(authAccounts.userId, auth.session.user.id))).limit(1);
  if (!stillOwned.length) return NextResponse.json({ error: "Способ входа не найден", code: "ACCOUNT_NOT_FOUND" }, { status: 404 });
  // Better Auth 1.7 expects the local account row ID, not the provider's subject.
  await getAuth().api.unlinkAccount({ headers: request.headers, body: { accountId: selected.id } });
  queueAuthEmail({ template: "security-notification", to: auth.session.user.email, title: "Способ входа отключён — Weekend Compass", message: "Один из способов входа был отключён. Если это были не вы, проверьте безопасность аккаунта." });
  return NextResponse.json({ status: true });
}
