"use client";
import { useRouter } from "next/navigation";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";

type SafeSession = { token: string; createdAt: string | Date; updatedAt: string | Date; expiresAt: string | Date };

export function SecurityCenter({ hasPassword }: { hasPassword: boolean }) {
  const [sessions, setSessions] = useState<SafeSession[]>([]); const [currentToken, setCurrentToken] = useState(""); const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  async function refresh() { try { const [session, list] = await Promise.all([authClient.getSession(), authClient.listSessions()]); setCurrentToken(session.session.token); setSessions(list as SafeSession[]); } catch { setStatus("Не удалось загрузить сеансы."); } }
  useEffect(() => { queueMicrotask(() => void refresh()); }, []);
  const router = useRouter();
  async function changePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const currentPassword = String(data.get("currentPassword") || "");
    const newPassword = String(data.get("newPassword") || "");
    if (currentPassword === newPassword) { setStatus("Новый пароль должен отличаться от текущего."); return; }
    if (newPassword !== String(data.get("confirmation") || "")) { setStatus("Новые пароли не совпадают."); return; }
    setBusy(true); setStatus("");
    try {
      await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: data.get("revoke") === "on" });
      form.reset(); setStatus("Пароль изменён."); await refresh();
    } catch (error) {
      if (error instanceof Error && error.message === "REAUTH_REQUIRED") router.push("/auth/reauth?next=/profile%23security");
      else setStatus("Не удалось изменить пароль.");
    } finally { setBusy(false); }
  }
  async function revoke(token: string) {
    setBusy(true);
    try {
      await authClient.revokeSession(token);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Discard client state after revoking this session.
      if (token === currentToken) { window.location.assign("/auth"); return; }
      await refresh(); setStatus("Сеанс завершён.");
    } catch { setStatus("Не удалось завершить сеанс."); }
    finally { setBusy(false); }
  }
  async function revokeOthers() { setBusy(true); try { await authClient.revokeOtherSessions(); await refresh(); setStatus("Остальные сеансы завершены."); } catch { setStatus("Не удалось завершить сеансы."); } finally { setBusy(false); } }
  return <section id="security" className="account-section"><h2>Безопасность</h2>{hasPassword && <form className="profile-card" aria-busy={busy} onSubmit={changePassword}><h3>Изменить пароль</h3><label>Текущий пароль<input name="currentPassword" type="password" autoComplete="current-password" minLength={10} maxLength={128} required/></label><label>Новый пароль<input name="newPassword" type="password" autoComplete="new-password" minLength={10} maxLength={128} required/></label><label>Повторите новый пароль<input name="confirmation" type="password" autoComplete="new-password" minLength={10} maxLength={128} required/></label><label className="inline-check"><input name="revoke" type="checkbox" defaultChecked/> Завершить остальные сессии</label><button className="submit" disabled={busy}>Изменить пароль</button></form>}<div className="profile-card"><div className="section-heading"><h3>Активные сеансы</h3><button type="button" disabled={busy || sessions.length < 2} onClick={revokeOthers}>Выйти на остальных устройствах</button></div><ul className="session-list">{sessions.map((session) => <li key={session.token}><div><b>{session.token === currentToken ? "Текущая сессия" : `Другая сессия от ${new Date(session.createdAt).toLocaleDateString("ru-RU")}`}</b><small>Обновлена {new Date(session.updatedAt).toLocaleString("ru-RU")} · действует до {new Date(session.expiresAt).toLocaleString("ru-RU")}</small></div>{session.token !== currentToken && <button type="button" disabled={busy} onClick={() => revoke(session.token)}>Завершить</button>}</li>)}</ul></div><p role="status" aria-live="polite">{status}</p></section>;
}
