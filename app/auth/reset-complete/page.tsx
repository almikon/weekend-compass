import Link from "next/link";
import { safeAuthRedirect } from "@/lib/auth-redirect";
import { AuthFlow } from "../AuthFlowPanel";

export default async function ResetCompletePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeAuthRedirect(params.next);
  return <AuthFlow title="Пароль обновлён"><p>Все прежние сеансы завершены. Теперь войдите с новым паролем.</p><Link className="auth-submit auth-link-button" href={`/auth?next=${encodeURIComponent(next)}`}>Перейти ко входу</Link></AuthFlow>;
}
