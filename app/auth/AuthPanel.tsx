"use client";

import { useState } from "react";

type Mode = "signin" | "signup";

export function AuthPanel({ authConfigured, googleConfigured, initialMode, next, oauthError }: {
  authConfigured: boolean;
  googleConfigured: boolean;
  initialMode: Mode;
  next: string;
  oauthError: boolean;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [busy, setBusy] = useState<"email" | "google" | "">("");
  const [error, setError] = useState(oauthError ? "Не удалось войти через Google. Попробуйте ещё раз." : "");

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
    const payload = mode === "signup"
      ? { email, password, name: String(form.get("name") ?? "").trim(), callbackURL: next }
      : { email, password, rememberMe: true, callbackURL: next };
    try {
      const response = await fetch(`/api/auth/${mode === "signup" ? "sign-up" : "sign-in"}/email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        setError(response.status === 503 ? "Авторизация пока не настроена." : mode === "signup" ? "Не удалось создать аккаунт. Проверьте данные или попробуйте войти." : "Неверная почта или пароль.");
        return;
      }
      window.location.assign(next);
    } catch {
      setError("Не удалось связаться с сервером. Попробуйте ещё раз.");
    } finally {
      setBusy("");
    }
  }

  async function signInWithGoogle() {
    setBusy("google");
    setError("");
    try {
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

  return <div className="auth-panel">
    <div className="auth-tabs" role="tablist" aria-label="Тип авторизации">
      <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => switchMode("signin")}>Вход</button>
      <button type="button" role="tab" aria-selected={mode === "signup"} onClick={() => switchMode("signup")}>Регистрация</button>
    </div>
    {!authConfigured ? <p className="auth-alert" role="alert">Авторизация не настроена. Гостевой поиск продолжает работать.</p> : <>
      {googleConfigured && <><button className="google-auth" type="button" disabled={Boolean(busy)} onClick={signInWithGoogle}><span aria-hidden="true">G</span>{busy === "google" ? "Переходим в Google…" : "Продолжить с Google"}</button><div className="auth-divider"><span>или</span></div></>}
      <form className="auth-form" onSubmit={submitEmail}>
        {mode === "signup" && <label>Имя<input name="name" type="text" autoComplete="name" minLength={2} maxLength={200} required/></label>}
        <label>Электронная почта<input name="email" type="email" autoComplete="email" maxLength={320} required/></label>
        <label>Пароль<input name="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={10} maxLength={128} required/><small>{mode === "signup" ? "Минимум 10 символов" : ""}</small></label>
        <button className="auth-submit" type="submit" disabled={Boolean(busy)}>{busy === "email" ? "Подождите…" : mode === "signup" ? "Создать аккаунт" : "Войти"}</button>
      </form>
      {!googleConfigured && <p className="auth-note">Вход через Google появится после настройки OAuth. Почта и пароль уже доступны.</p>}
    </>}
    {error && <p className="auth-alert" role="alert">{error}</p>}
    <p className="auth-legal">Продолжая, вы соглашаетесь с <a href="/terms">условиями</a> и <a href="/privacy">политикой конфиденциальности</a>.</p>
  </div>;
}
