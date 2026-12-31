"use client";
import { useRouter } from "next/navigation";

import Link from "next/link";
import { useState } from "react";

export function DeleteAccountPanel() {
  const [confirmation, setConfirmation] = useState(""); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const router = useRouter();
  async function remove() {
    setBusy(true); setError("");
    const response = await fetch("/api/profile", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) }).catch(() => null);
    if (response?.status === 401 && (await response.clone().json().catch(() => null))?.code === "REAUTH_REQUIRED") {
      router.replace("/auth/reauth?next=/profile/delete");
      return;
    }
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Discard all client state of the deleted account.
    if (response?.ok) window.location.assign("/?accountDeleted=1");
    else { setError((await response?.json().catch(() => null))?.error || "Не удалось удалить аккаунт."); setBusy(false); }
  }
  return <main className="profile-page"><Link href="/profile#data">← Вернуться к данным</Link><section className="profile-card delete-card"><h1>Удалить аккаунт</h1><p><b>Это действие необратимо.</b> Аккаунт, способы входа, настройки, избранное и все сеансы будут удалены сразу.</p><p>История поиска станет анонимной и будет удалена по общей политике хранения.</p><label>Для подтверждения введите УДАЛИТЬ<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="off"/></label>{error && <p className="auth-alert" role="alert">{error}</p>}<button className="danger-button" type="button" disabled={confirmation !== "УДАЛИТЬ" || busy} onClick={remove}>{busy ? "Удаляем…" : "Удалить аккаунт навсегда"}</button></section></main>;
}
