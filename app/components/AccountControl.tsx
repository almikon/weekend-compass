"use client";

import { useEffect, useState } from "react";

type SessionPayload = { user: { email: string } } | null;

export function AccountControl() {
  const [session, setSession] = useState<SessionPayload>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("authError")) queueMicrotask(() => setError("Вход не завершён. Попробуйте ещё раз."));
    else if (params.has("loginRequired")) queueMicrotask(() => setError("Войдите, чтобы открыть избранное и историю."));
    fetch("/api/auth/get-session", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  async function signIn() {
    setError("");
    const response = await fetch("/api/auth/sign-in/social", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "github", callbackURL: "/", errorCallbackURL: "/?authError=oauth" }),
    });
    const data = await response.json().catch(() => null) as { url?: string; error?: string } | null;
    if (response.ok && data?.url) window.location.assign(data.url);
    else setError(response.status === 503 ? "Вход пока не настроен." : "Не удалось начать вход. Попробуйте ещё раз.");
  }

  async function signOut() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (response.ok) window.location.assign("/");
    else setError("Не удалось выйти. Повторите попытку.");
  }

  return <div className="account-control">
    {session ? <><a href="/saved">Избранное и история</a><a href="/profile">Профиль</a><button type="button" onClick={signOut}>Выйти</button></> : <button type="button" disabled={loading} onClick={signIn}>{loading ? "…" : "Войти через GitHub"}</button>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
