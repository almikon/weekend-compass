"use client";
import { useRouter } from "next/navigation";

import Link from "next/link";
import { useState } from "react";

export function DataPrivacy() {
  const [status, setStatus] = useState("");
  const router = useRouter();
  async function download() {
    setStatus("Готовим экспорт…");
    const response = await fetch("/api/profile/export", { cache: "no-store" }).catch(() => null);
    if (response?.status === 401 && (await response.clone().json().catch(() => null))?.code === "REAUTH_REQUIRED") {
      router.push("/auth/reauth?next=/profile%23data");
      return;
    }
    if (!response?.ok) { setStatus("Не удалось подготовить экспорт."); return; }
    const url = URL.createObjectURL(await response.blob());
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `weekend-compass-export-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setStatus("Экспорт скачан.");
  }
  return <section id="data" className="account-section"><h2>Данные и приватность</h2><div className="profile-card privacy-actions"><h3>Экспорт</h3><p>В файл входят профиль, настройки поездок, избранное и сохранённая история. Пароли, OAuth-токены, session tokens и внутренние логи не включаются.</p><button className="export-link" type="button" onClick={download}>Скачать JSON-экспорт</button><h3>Удаление аккаунта</h3><p>Identity, настройки, избранное и сеансы удаляются сразу. Поиски обезличиваются и хранятся до общего retention expiry.</p><Link className="danger-link" href="/profile/delete">Перейти к удалению аккаунта</Link></div><p role="status" aria-live="polite">{status}</p></section>;
}
