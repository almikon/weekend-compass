"use client";
import { useEffect, useState } from "react";
import { CONSENT_VERSION, parseConsent } from "@/lib/consent";
import Link from "next/link";

export function ConsentControl() {
  const [open, setOpen] = useState(false);
  useEffect(() => { queueMicrotask(() => setOpen(!parseConsent(localStorage.getItem("weekend-compass.consent")))); }, []);
  function decide(analytics: boolean) {
    localStorage.setItem("weekend-compass.consent", JSON.stringify({ version: CONSENT_VERSION, analytics, decidedAt: new Date().toISOString() }));
    window.dispatchEvent(new Event("weekend-compass:consent")); setOpen(false);
  }
  return <>{open && <aside className="consent" role="dialog" aria-labelledby="consent-title"><h2 id="consent-title">Настройки приватности</h2><p>Необходимое хранилище поддерживает вход и ваш выбор. Необязательная аналитика включается только с вашего согласия.</p><div><button onClick={() => decide(false)}>Только необходимое</button><button onClick={() => decide(true)}>Разрешить аналитику</button></div><Link href="/cookies">Подробнее</Link></aside>}<button className="consent-settings" onClick={() => setOpen(true)}>Настройки приватности</button></>;
}
