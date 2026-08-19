import Link from "next/link";
import { isAuthConfigured, isGoogleAuthConfigured } from "@/lib/auth";
import { safeAuthRedirect } from "@/lib/auth-redirect";
import { AuthPanel } from "./AuthPanel";

export default async function AuthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <main className="auth-page">
    <Link className="auth-back" href="/">← Вернуться к поиску</Link>
    <section className="auth-shell" aria-labelledby="auth-title">
      <div className="auth-intro"><div className="brand auth-brand"><span aria-hidden="true">↗</span> Weekend Compass</div><h1 id="auth-title">Ваши поездки<br/>в одном месте</h1><p>Сохраняйте направления, повторяйте удачные поиски и используйте свои настройки на любом устройстве.</p></div>
      <AuthPanel authConfigured={isAuthConfigured()} googleConfigured={isGoogleAuthConfigured()} passkeyEnabled={process.env.AUTH_PASSKEY_ENABLED === "true"} initialMode={params.mode === "signup" ? "signup" : "signin"} next={safeAuthRedirect(params.next)} oauthError={params.error === "oauth"}/>
    </section>
  </main>;
}
