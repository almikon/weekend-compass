"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type SessionPayload = { user: { email: string } } | null;

export function AccountControl() {
  const [session, setSession] = useState<SessionPayload>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("authError")) queueMicrotask(() => setError("Вход не завершён. Попробуйте ещё раз."));
    fetch("/api/auth/get-session", { cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then(setSession)
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!open) return;
    function close(event: MouseEvent) { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); }
    function keydown(event: KeyboardEvent) { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } }
    document.addEventListener("mousedown", close); document.addEventListener("keydown", keydown);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", keydown); };
  }, [open]);

  async function signOut() {
    const response = await fetch("/api/auth/sign-out", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Drop all in-memory account state, including when already on the home page.
    if (response.ok) window.location.assign("/");
    else setError("Не удалось выйти. Повторите попытку.");
  }

  const label = session?.user.email.split("@")[0] || "Аккаунт";
  return <div className="account-control" ref={rootRef}>
    {session ? <><button className="account-trigger" ref={triggerRef} type="button" aria-expanded={open} aria-controls="account-menu" onClick={() => setOpen((value) => !value)}><span aria-hidden="true">{label.slice(0, 1).toUpperCase()}</span><b>{label}</b></button><div id="account-menu" className="account-menu" hidden={!open}><Link href="/saved" onClick={() => setOpen(false)}>Избранное и история</Link><Link href="/profile" onClick={() => setOpen(false)}>Профиль</Link><button type="button" onClick={signOut}>Выйти</button></div></> : loading ? <button type="button" disabled aria-label="Проверяем авторизацию">…</button> : <Link href="/auth">Войти</Link>}
    {error && <span role="alert">{error}</span>}
  </div>;
}
