"use client";

import { useEffect, useState } from "react";
import type { PublicTrip } from "@/lib/trip/publication";
import { displayDate } from "@/lib/russian-date";
import styles from "../trip/trip.module.css";

export function Reader() {
  const [data, setData] = useState<PublicTrip>();
  const [message, setMessage] = useState("Открываем программу…");
  useEffect(() => {
    let current: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      current?.abort();
      clearTimeout(timer);
      const controller = current = new AbortController();
      const id = location.hash.slice(1);
      setData(undefined);
      setMessage("Ссылка недействительна, отозвана или истекла.");
      if (!/^[\w-]{43}$/.test(id)) return;
      try {
        setMessage("Открываем программу…");
        const res = await fetch("/api/trip/share", { method: "POST", credentials: "omit", cache: "no-store",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }), signal: controller.signal });
        if (controller.signal.aborted) return;
        if (res.status === 404) return setMessage("Ссылка недействительна, отозвана или истекла.");
        if (!res.ok) throw Error();
        const trip: PublicTrip = await res.json();
        if (controller.signal.aborted) return;
        setData(trip);
        timer = setTimeout(load, Math.min(2147483647, Math.max(1000, trip.expires - Date.now())));
      } catch { if (!controller.signal.aborted) setMessage("Не удалось загрузить поездку. Обновите страницу."); }
    }
    const reload = () => { void load(); };
    reload();
    window.addEventListener("hashchange", reload);
    window.addEventListener("focus", reload);
    return () => {
      current?.abort();
      clearTimeout(timer);
      window.removeEventListener("hashchange", reload);
      window.removeEventListener("focus", reload);
    };
  }, []);
  const trip = data?.summary;
  return <main className={styles.page}><article className={styles.card}>
    <h1>{trip?.name ?? "Программа поездки"}</h1>
    {trip ? <>
      <p>{displayDate(trip.date)} · время московское</p>
      <ol>{trip.stops.map((stop, i) => <li key={i}>{stop.start}–{stop.end} · {stop.name}</li>)}</ol>
      <p>Возвращение в {trip.home}</p>
      <p>Расходы ≈ {trip.subtotal} ₽{trip.incomplete && " · смета неполная"}</p>
    </> : <p role="status">{message}</p>}
  </article></main>;
}
