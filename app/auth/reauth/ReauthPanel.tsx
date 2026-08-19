"use client";

import { useState } from "react";
import { AuthFlow } from "../AuthFlowPanel";

export function ReauthPanel({ next }: { next: string }) {
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const password = String(new FormData(event.currentTarget).get("password") || "");
    const response = await fetch("/api/account/reauth/complete", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
    if (response?.ok) window.location.assign(next); else { setError("Не удалось подтвердить пароль."); setBusy(false); }
  }
  return <AuthFlow title="Подтвердите, что это вы"><p>Для защиты данных снова введите текущий пароль.</p><form className="auth-form" aria-busy={busy} onSubmit={submit}><label>Текущий пароль<input name="password" type="password" autoComplete="current-password" minLength={10} maxLength={128} required/></label>{error && <p className="auth-alert" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>Продолжить</button></form></AuthFlow>;
}
