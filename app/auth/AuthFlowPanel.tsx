"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const NEUTRAL_MESSAGE = "Если адрес подходит, письмо отправлено";

export function CheckEmailPanel({ next }: { next: string }) {
  const [cooldown, setCooldown] = useState(0);
  const [message, setMessage] = useState("Мы отправили письмо с подтверждением, если адрес подходит.");
  const emailRef = useRef("");
  useEffect(() => { emailRef.current = sessionStorage.getItem("weekend-compass.pending-email") || ""; }, []);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);
  async function resend() {
    if (!emailRef.current || cooldown) return;
    setCooldown(60);
    await fetch("/api/auth/send-verification-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: emailRef.current, callbackURL: `/auth/verify-email?next=${encodeURIComponent(next)}` }) }).catch(() => null);
    setMessage(NEUTRAL_MESSAGE);
  }
  return <AuthFlow title="Проверьте почту"><p role="status">{message}</p><button className="auth-submit" type="button" disabled={cooldown > 0} onClick={resend}>{cooldown ? `Повторить через ${cooldown} сек.` : "Отправить ещё раз"}</button><Link href="/auth">Вернуться ко входу</Link></AuthFlow>;
}

export function ForgotPasswordPanel({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true);
    const email = String(new FormData(event.currentTarget).get("email") || "").trim();
    await fetch("/api/auth/request-password-reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, redirectTo: `/auth/reset-password?next=${encodeURIComponent(next)}` }) }).catch(() => null);
    setBusy(false); setSent(true);
  }
  return <AuthFlow title="Восстановление пароля">{sent ? <><p role="status">{NEUTRAL_MESSAGE}</p><Link href="/auth">Вернуться ко входу</Link></> : <form className="auth-form" aria-busy={busy} onSubmit={submit}><label>Электронная почта<input name="email" type="email" autoComplete="email" maxLength={320} required/></label><button className="auth-submit" disabled={busy}>{busy ? "Отправляем…" : "Получить ссылку"}</button></form>}</AuthFlow>;
}

export function ResetPasswordPanel({ token, next, invalid }: { token: string; next: string; invalid: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false); const [error, setError] = useState(invalid ? "Ссылка недействительна или устарела." : "");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = new FormData(event.currentTarget); const password = String(form.get("password") || "");
    if (password !== String(form.get("confirmation") || "")) { setError("Пароли не совпадают."); return; }
    setBusy(true); setError("");
    const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ newPassword: password, token }) }).catch(() => null);
    if (response?.ok) router.replace(`/auth/reset-complete?next=${encodeURIComponent(next)}`); else { setError("Ссылка недействительна или устарела."); setBusy(false); }
  }
  return <AuthFlow title="Новый пароль">{!token || invalid ? <><p className="auth-alert" role="alert">{error}</p><Link href={`/auth/forgot-password?next=${encodeURIComponent(next)}`}>Запросить новую ссылку</Link></> : <form className="auth-form" aria-busy={busy} onSubmit={submit}><label>Новый пароль<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={128} required/></label><label>Повторите пароль<input name="confirmation" type="password" autoComplete="new-password" minLength={10} maxLength={128} required/></label>{error && <p className="auth-alert" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить пароль"}</button></form>}</AuthFlow>;
}

export function AuthFlow({ title, children }: { title: string; children: React.ReactNode }) {
  return <main className="auth-page"><section className="auth-flow" aria-labelledby="auth-flow-title"><Link className="brand" href="/"><span aria-hidden="true">↗</span> Weekend Compass</Link><h1 id="auth-flow-title">{title}</h1>{children}</section></main>;
}
