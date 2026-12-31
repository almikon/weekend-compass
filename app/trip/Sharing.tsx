"use client";

import { useState } from "react";
import styles from "./trip.module.css";

type LinkRecord = { id: string; revoke: string; expires: number };
const key = "wc:managed-links:1";
function read(): LinkRecord[] {
  const all: LinkRecord[] = JSON.parse(localStorage.getItem(key) || "[]");
  return all.filter(item => item.expires > Date.now());
}
async function send(body: object) {
  return fetch("/api/trip/share", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(10000) });
}

export function Sharing({ draft }: { draft?: string }) {
  const [links, setLinks] = useState<LinkRecord[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(target?: LinkRecord) {
    setBusy(true);
    setMessage("");
    try {
      if (!target) {
        const current = read();
        localStorage.setItem(key, JSON.stringify(current));
      }
      const response = await send(target ? { id: target.id, revoke: target.revoke } : { draft });
      if (!response.ok) return setMessage(response.status === 403 ? "Обновите поиск и проверьте приглашение." : "Сервис ссылок недоступен. Попробуйте позже.");
      const updated = target ? read().filter(item => item.id !== target.id) : [await response.json(), ...read()];
      setLinks(updated);
      localStorage.setItem(key, JSON.stringify(updated));
      setMessage(target ? "Ссылка отозвана." : "Ссылка создана. Скопируйте её из поля ниже.");
    } catch { setMessage("Проверьте сеть и доступ к памяти браузера. Не закрывайте страницу до отзыва ссылки, если её не удалось сохранить."); }
    finally { setBusy(false); }
  }
  return <details onToggle={event => {
    if (event.currentTarget.open) {
      try { setLinks(read()); } catch { setMessage("Хранилище браузера недоступно."); }
    }
  }}>
    <summary className={styles.secondary}>{draft ? "Поделиться программой" : "Мои ссылки на поездки"}</summary>
    {draft && <>
      <p>Любой со ссылкой увидит дату, направление, остановки, возвращение и общую сумму на 30 дней. Домашняя точка и состав компании скрыты.</p>
      <p>Отозвать ссылку можно только в этом браузере. Очистка его данных лишит вас этой возможности.</p>
      <button className={styles.primary} disabled={busy} onClick={() => change()}>Создать ссылку на 30 дней</button>
    </>}
    <p role="status">{message}</p>
    {!links.length && <p>На этом устройстве нет активных ссылок.</p>}
    {links.map(item => <div key={item.id}>
      <label>Ссылка до {new Date(item.expires).toLocaleString("ru-RU")}
        <input readOnly onFocus={e => e.target.select()} value={`${location.origin}/shared#${item.id}`}/>
      </label>
      <button className={styles.secondary} disabled={busy} onClick={() => change(item)}>Отозвать ссылку</button>
    </div>)}
  </details>;
}
