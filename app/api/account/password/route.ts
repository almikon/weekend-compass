import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { rejectCrossOriginMutation, requireFreshSession } from "@/lib/auth-guard";
import { queueAuthEmail } from "@/lib/email";
import { readJsonBody, RequestBodyError } from "@/lib/security/body";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  const rejected = rejectCrossOriginMutation(request); if (rejected) return rejected;
  const auth = await requireFreshSession(request); if (!auth.ok) return auth.response;
  const limited = await enforceRateLimit(request, "account", auth.session.user.id); if (limited) return limited;
  let body: { newPassword?: unknown; confirmation?: unknown };
  try { body = await readJsonBody(request, 2_048) as typeof body; }
  catch (error) { return error instanceof RequestBodyError ? NextResponse.json({ error: error.message }, { status: error.status }) : NextResponse.json({ error: "Некорректный запрос" }, { status: 400 }); }
  if (typeof body.newPassword !== "string" || body.newPassword.length < 10 || body.newPassword.length > 128 || body.newPassword !== body.confirmation) return NextResponse.json({ error: "Пароли не совпадают или не соответствуют требованиям" }, { status: 400 });
  try { await getAuth().api.setPassword({ headers: request.headers, body: { newPassword: body.newPassword } }); }
  catch { return NextResponse.json({ error: "Не удалось установить пароль" }, { status: 400 }); }
  queueAuthEmail({ template: "security-notification", to: auth.session.user.email, title: "Добавлен вход по паролю — Weekend Compass", message: "Для вашего аккаунта был установлен пароль. Если это были не вы, проверьте способы входа." });
  return NextResponse.json({ status: true });
}
