"use client";

import { useState } from "react";
import type { Plan } from "@/lib/trip/plan";
import { tripSummary } from "@/lib/trip/summary";
import styles from "./trip.module.css";

export function Download({ plan, date, onUse }: { plan: Plan; date: string; onUse: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const { programPdf } = await import("@/lib/trip/pdf");
      await programPdf(tripSummary(plan, date)).download(`weekend-${date}.pdf`);
      onUse();
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <>
    <button className={styles.secondary} disabled={busy} onClick={download}>
      {busy ? "Готовим PDF…" : "Скачать программу в PDF"}
    </button>
    {failed && <p role="alert">Не удалось создать PDF. Проверьте подключение и повторите попытку.</p>}
  </>;
}
