"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { trackClientEvent } from "@/lib/client-analytics";
import { trackAccountFunnel } from "@/lib/account-funnel";

export function FavoriteButton({ searchId, destinationId }: { searchId: string; destinationId: string }) {
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "guest" | "error">("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/favorites", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (response.status === 401) { setStatus("guest"); return; }
      if (!response.ok) throw new Error();
      const data = await response.json() as { items: Array<{ destinationId: string }> };
      setSaved(data.items.some((item) => item.destinationId === destinationId));
      setStatus("ready");
    }).catch(() => { if (!controller.signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [destinationId]);

  async function toggle() {
    setStatus("saving");
    try {
      const response = await fetch("/api/favorites", {
        method: saved ? "DELETE" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(saved ? { destinationId } : { searchId, destinationId }),
      });
      if (response.status === 401) { setStatus("guest"); return; }
      if (!response.ok) throw new Error();
      const next = !saved;
      setSaved(next);
      setStatus("ready");
      trackClientEvent({ eventName: next ? "favorite_saved" : "favorite_removed", searchId, destinationId });
      if (next) trackAccountFunnel("first_favorite", true);
    } catch { setStatus("error"); }
  }

  if (status === "guest") return <Link className="favorite-button" href="/auth">Войти, чтобы сохранить</Link>;
  return <button className="favorite-button" type="button" aria-pressed={saved} disabled={status === "loading" || status === "saving"} onClick={toggle}>
    {status === "loading" ? "Проверяем…" : status === "saving" ? "Сохраняем…" : status === "error" ? "Повторить сохранение" : saved ? "★ В избранном" : "☆ В избранное"}
  </button>;
}
