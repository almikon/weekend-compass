import Link from "next/link";
import { safeAuthRedirect } from "@/lib/auth-redirect";
import { AuthFlow } from "../AuthFlowPanel";
import { VerificationFunnel } from "./VerificationFunnel";

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeAuthRedirect(params.next);
  const failed = Boolean(params.error);
  return <AuthFlow title={failed ? "Не удалось подтвердить почту" : "Почта подтверждена"}>{failed ? <><p className="auth-alert" role="alert">Ссылка недействительна или устарела.</p><Link href={`/auth/check-email?next=${encodeURIComponent(next)}`}>Отправить письмо ещё раз</Link></> : <><VerificationFunnel/><p role="status">Аккаунт готов. Можно продолжить.</p><Link className="auth-submit auth-link-button" href={next}>Продолжить</Link></>}</AuthFlow>;
}
