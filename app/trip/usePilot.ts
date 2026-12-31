"use client";

import { useRef, useState } from "react";
import type { Stage } from "@/lib/trip/metrics";

export function usePilot() {
  const [enabled, setEnabled] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef(false);
  const started = useRef(false);
  const pending = useRef(Promise.resolve());
  function send(stage?: Stage) {
    pending.current = pending.current.then(async () => {
      if (stage && !active.current) return;
      try {
        const response = await fetch("/api/trip/metrics", {
          method: stage ? "POST" : "DELETE", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(stage ? { consent: true, stage } : {}), signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw Error();
        if (!stage) setNotice("События удалены.");
      } catch {
        if (!stage) setNotice("Не удалось подтвердить удаление. Повторите попытку.");
      }
    });
  }
  function consent(value: boolean) {
    if (value) {
      try {
        if (navigator.doNotTrack === "1" || localStorage.getItem("weekend-compass.analytics") === "off") {
          setNotice("Сбор отключён настройками приватности.");
          return;
        }
      } catch { return; }
    }
    active.current = value;
    started.current = false;
    setEnabled(value);
    setNotice("");
    if (!value) send();
  }
  function record(stage: Stage) {
    if (!active.current) return;
    if (stage === "started") started.current = true;
    if (started.current) send(stage);
  }
  return { enabled, notice, consent, record };
}
