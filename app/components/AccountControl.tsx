"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type SessionPayload = { user: { email: string } } | null;

export function AccountControl() {
  const [session, setSession] = useState<SessionPayload>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("authError")) queueMicrotask(() => setError("Вход не завершён. Попробуйте ещё раз."));
    fetch("/api/auth/get-session", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  async function signOut() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (response.ok) window.location.assign("/");
    else setError("Не удалось выйти. Повторите попытку.");
  }

  return <div className="account-control">
    {session ? <><Link href="/saved">Избранное и история</Link><Link href="/profile">Профиль</Link><button type="button" onClick={signOut}>Выйти</button></> : loading ? <button type="button" disabled aria-label="Проверяем авторизацию">…</button> : <Link href="/auth">Войти</Link>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
