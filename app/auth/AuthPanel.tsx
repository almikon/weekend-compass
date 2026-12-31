"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { trackAccountFunnel } from "@/lib/account-funnel";

type Mode = "signin" | "signup";

export function AuthPanel({ authConfigured, googleConfigured, passkeyEnabled, initialMode, next, oauthError }: {
  authConfigured: boolean;
  googleConfigured: boolean;
  passkeyEnabled: boolean;
  initialMode: Mode;
  next: string;
  oauthError: boolean;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const router = useRouter();
  const [busy, setBusy] = useState<"email" | "google" | "passkey" | "">("");
  const [error, setError] = useState(oauthError ? "Не удалось войти через Google. Попробуйте ещё раз." : "");
  const [showPassword, setShowPassword] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  function switchMode(value: Mode) {
    setMode(value);
    setError("");
  }

  async function submitEmail(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("email");
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const verificationResult = `/auth/verify-email?next=${encodeURIComponent(next)}`;
    const payload = mode === "signup"
      ? { email, password, name: String(form.get("name") ?? "").trim(), callbackURL: verificationResult }
      : { email, password, rememberMe: form.get("rememberMe") === "on", callbackURL: next };
    try {
      if (mode === "signup") trackAccountFunnel("signup_started");
      sessionStorage.setItem("weekend-compass.auth-next", next);
      const response = await fetch(`/api/auth/${mode === "signup" ? "sign-up" : "sign-in"}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null) as { code?: string } | null;
        if (body?.code === "EMAIL_NOT_VERIFIED") {
          sessionStorage.setItem("weekend-compass.pending-email", email);
          router.push(`/auth/check-email?next=${encodeURIComponent(next)}`);
          return;
        }
        setError(response.status === 503 ? "Авторизация пока не настроена." : mode === "signup" ? "Не удалось создать аккаунт. Проверьте данные или попробуйте войти." : "Неверная почта или пароль.");
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      const body = await response.json().catch(() => null) as { twoFactorRedirect?: boolean } | null;
      if (body?.twoFactorRedirect) {
        router.push(`/auth/2fa?next=${encodeURIComponent(next)}`);
        return;
      }
      if (mode === "signup") {
        trackAccountFunnel("signup_completed", true);
        sessionStorage.setItem("weekend-compass.pending-email", email);
        router.push(`/auth/check-email?next=${encodeURIComponent(next)}`);
      } else { trackAccountFunnel("first_login", true); window.location.assign(next); }
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setBusy("");
    }
  }

  async function signInWithGoogle() {
    setBusy("google");
    setError("");
    try {
      sessionStorage.setItem("weekend-compass.auth-next", next);
      const errorCallbackURL = `/auth?error=oauth&next=${encodeURIComponent(next)}`;
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: "google", callbackURL: next, errorCallbackURL }),
      });
      const data = await response.json().catch(() => null) as { url?: string } | null;
      if (!response.ok || !data?.url) {
        setError(response.status === 503 ? "Авторизация пока не настроена." : "Не удалось начать вход через Google.");
        return;
      }
      window.location.assign(data.url);
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy("");
    }
  }

  async function signInWithPasskey() {
    setBusy("passkey"); setError(""); sessionStorage.setItem("weekend-compass.auth-next", next);
    try { await authClient.signInPasskey(); trackAccountFunnel("first_login", true); window.location.assign(next); }
    catch { setError("Ключ доступа не сработал. Используйте Google или почту."); requestAnimationFrame(() => errorRef.current?.focus()); }
    finally { setBusy(""); }
  }

  return <div className="auth-panel">
    <div className="auth-tabs" role="tablist" aria-label="Тип авторизации">
      <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => switchMode("signin")}>Вход</button>
      <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => switchMode("signup")}>Регистрация</button>
    </div>
    {!authConfigured ? <p className="auth-alert" role="alert">Авторизация не настроена. Гостевой поиск продолжает работать.</p> : <>
      {googleConfigured && <><button className="google-auth" type="button" disabled={Boolean(busy)} onClick={signInWithGoogle}><span aria-hidden="true">G</span>{busy === "google" ? "Переходим в Google…" : "Продолжить с Google"}</button><div className="auth-divider"><span>или</span></div></>}
      {passkeyEnabled && mode === "signin" && <><button className="google-auth" type="button" disabled={Boolean(busy)} onClick={signInWithPasskey}>{busy === "passkey" ? "Проверяем ключ…" : "Войти с ключом доступа"}</button><div className="auth-divider"><span>или</span></div></>}
      <form className="auth-form" onSubmit={submitEmail} aria-busy={busy === "email"}>
        {mode === "signup" && <label>Имя<input name="name" type="text" autoComplete="name" minLength={2} maxLength={200} required/></label>}
        <label>Электронная почта<input name="email" type="email" autoComplete="email" maxLength={320} required/></label>
        <label>Пароль<span className="password-field"><input name="password" type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={10} maxLength={128} required/><button type="button" aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Скрыть" : "Показать"}</button></span><small>{mode === "signup" ? "Минимум 10 символов" : ""}</small></label>
        {mode === "signin" && <div className="auth-options"><label><input name="rememberMe" type="checkbox"/> Запомнить меня</label><Link href={`/auth/forgot-password?next=${encodeURIComponent(next)}`}>Забыли пароль?</Link></div>}
        <button className="auth-submit" type="submit" disabled={Boolean(busy)}>{busy === "email" ? "Подождите…" : mode === "signup" ? "Создать аккаунт" : "Войти"}</button>
      </form>
      {!googleConfigured && <p className="auth-note">Вход через Google появится после настройки OAuth. Почта и пароль уже доступны.</p>}
    </>}
    {error && <p className="auth-alert" role="alert" tabIndex={-1} ref={errorRef}>{error}</p>}
    <p className="auth-legal">Продолжая, вы соглашаетесь с <a href="/terms">условиями</a> и <a href="/privacy">политикой конфиденциальности</a>.</p>
  </div>;
}
