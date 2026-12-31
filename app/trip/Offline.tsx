"use client";

import { useState } from "react";
import type { Plan } from "@/lib/trip/plan";
import { offlineKey, offlineUrl } from "@/lib/trip/offline";
import { tripSummary } from "@/lib/trip/summary";
import styles from "./trip.module.css";

async function installReader() {
  const registration = await navigator.serviceWorker.register("/trip/offline/sw.js");
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw Error("Missing reader");
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => finish(false), 15000);
    function finish(ok: boolean) {
      clearTimeout(timer);
      worker?.removeEventListener("statechange", check);
      if (ok) resolve(); else reject(Error("Reader unavailable"));
    }
    function check() {
      if (worker?.state === "activated") finish(true);
      if (worker?.state === "redundant") finish(false);
    }
    worker.addEventListener("statechange", check);
    check();
  });
  if (!await caches.match(offlineUrl, { cacheName: "wc-offline-reader-v1" })) throw Error("Reader missing");
}

export function Offline({ plan, date, onUse }: { plan: Plan; date: string; onUse: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save() {
    setBusy(true);
    try {
      await installReader();
      const savedAt = Date.now();
      localStorage.setItem(offlineKey, JSON.stringify({ ...tripSummary(plan, date), savedAt }));
      onUse();
      setMessage(`Сохранено: ${new Date(savedAt).toLocaleString("ru-RU")}. Добавьте страницу копии в закладки.`);
    } catch {
      setMessage("Не удалось сохранить поездку. Проверьте доступ к памяти браузера или скачайте PDF.");
    } finally { setBusy(false); }
  }
  return <details>
    <summary className={styles.secondary}>Просмотр без сети</summary>
    <p>В этом браузере останется одна программа. Новая копия заменит предыдущую. Её сможет открыть любой пользователь этого профиля без приглашения.</p>
    <button className={styles.primary} disabled={busy} onClick={save}>Сохранить на устройстве</button>
    <p role="status">{message}</p>
    <a href={offlineUrl} target="_blank" rel="noreferrer">Открыть или удалить копию ↗</a>
  </details>;
}
