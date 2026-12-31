"use client";

import { useCallback, useEffect, useState } from "react";
import type { FavoriteItem, HistoryItem } from "@/lib/storage/contracts";
import { historicalDataLabel } from "@/lib/saved-trips";
import { trackClientEvent } from "@/lib/client-analytics";
import { trackAccountFunnel } from "@/lib/account-funnel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { runRepeatedSearch } from "@/lib/repeat-search";

export default function SavedPage() {
  const router = useRouter();
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [favoriteResponse, historyResponse] = await Promise.all([fetch("/api/favorites", { cache: "no-store" }), fetch("/api/history?limit=10", { cache: "no-store" })]);
      if (favoriteResponse.status === 401 || historyResponse.status === 401) { router.replace("/auth?next=/saved"); return; }
      if (!favoriteResponse.ok || !historyResponse.ok) throw new Error();
      const favoriteData = await favoriteResponse.json() as { items: FavoriteItem[] };
      const historyData = await historyResponse.json() as { items: HistoryItem[]; nextCursor: string | null };
      setFavorites(favoriteData.items); setHistory(historyData.items); setCursor(historyData.nextCursor);
    } catch { setError("Не удалось загрузить сохранённые поездки. Попробуйте ещё раз."); }
    finally { setLoading(false); }
  }, [router]);
  useEffect(() => { queueMicrotask(() => void load()); }, [load]);

  async function removeFavorite(item: FavoriteItem) {
    setBusy(`favorite-${item.destinationId}`);
    const response = await fetch("/api/favorites", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ destinationId: item.destinationId }) });
    if (response.ok) {
      setFavorites((current) => current.filter((value) => value.destinationId !== item.destinationId));
      if (item.sourceSearchId) trackClientEvent({ eventName: "favorite_removed", searchId: item.sourceSearchId, destinationId: item.destinationId });
    } else setError("Не удалось удалить направление.");
    setBusy("");
  }
  async function removeHistory(searchId: string) {
    if (!window.confirm("Удалить эту запись истории? Восстановить её не получится.")) return;
    setBusy(searchId);
    const response = await fetch(`/api/history/${searchId}`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: "{}" });
    if (response.ok) setHistory((current) => current.filter((item) => item.searchId !== searchId)); else setError("Не удалось удалить запись.");
    setBusy("");
  }
  async function clearHistory() {
    if (!window.confirm("Очистить всю историю поисков? Восстановить её не получится.")) return;
    setBusy("clear");
    const response = await fetch("/api/history", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation: "ОЧИСТИТЬ" }) });
    if (response.ok) { setHistory([]); setCursor(null); } else setError("Не удалось очистить историю.");
    setBusy("");
  }
  async function loadMore() {
    if (!cursor) return;
    setBusy("more");
    const response = await fetch(`/api/history?limit=10&cursor=${encodeURIComponent(cursor)}`, { cache: "no-store" });
    if (response.ok) { const data = await response.json() as { items: HistoryItem[]; nextCursor: string | null }; setHistory((current) => [...current, ...data.items]); setCursor(data.nextCursor); }
    else setError("Не удалось загрузить следующую страницу.");
    setBusy("");
  }
  async function repeat(searchId: string) {
    setBusy(`repeat-${searchId}`); setError("");
    try {
      const result = await runRepeatedSearch(searchId);
      sessionStorage.setItem("weekend-compass.repeated-search", JSON.stringify(result));
      trackClientEvent({ eventName: "search_repeated", searchId: result.request.searchId });
      trackAccountFunnel("first_repeated_search", true);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- The home page consumes the sessionStorage result only on mount.
      window.location.assign("/?repeated=1");
    } catch { setError("Не удалось повторить поиск со свежими данными."); setBusy(""); }
  }
  return <main className="saved-page">
    <Link href="/">← К поиску</Link><h1>Избранное и история</h1><p>Сохранённая погода и рейтинг — исторический снимок. Повторите поиск, чтобы получить свежие данные.</p>
    {loading && <p role="status">Загружаем…</p>}{error && <p role="alert" className="saved-error">{error}</p>}
    {!loading && <><section aria-labelledby="favorites-title"><h2 id="favorites-title">Избранные направления</h2>
      {!favorites.length ? <p className="saved-empty">Пока ничего не сохранено. Добавьте направление из результатов поиска.</p> : <div className="saved-grid">{favorites.map((item) => <article key={item.destinationId}>
        <span className="stale-label">{historicalDataLabel(item.sourceGeneratedAt)}</span><h3>{item.destination.name}</h3><p>{item.destination.country}</p><strong>Исторический рейтинг: {item.destination.score}/100</strong><p>Прогноз сохранён {new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(item.sourceGeneratedAt))} и мог устареть.</p>
        <button type="button" disabled={busy === `favorite-${item.destinationId}`} onClick={() => removeFavorite(item)}>Удалить из избранного</button>
      </article>)}</div>}</section>
      <section aria-labelledby="history-title"><div className="saved-section-head"><h2 id="history-title">История поисков</h2>{history.length > 0 && <button className="danger-button" disabled={busy === "clear"} onClick={clearHistory}>Очистить историю</button>}</div>
      {!history.length ? <p className="saved-empty">История пуста. Выполненные после входа поиски появятся здесь.</p> : <div className="history-list">{history.map((item) => <article key={item.searchId}><div><span className="stale-label">{historicalDataLabel(item.generatedAt)}</span><h3>{new Intl.DateTimeFormat("ru-RU", { dateStyle: "long", timeStyle: "short" }).format(new Date(item.generatedAt))}</h3><p>{item.results.slice(0, 3).map((result) => `${result.name} — исторический score ${result.score}/100`).join(" · ") || "Результатов не было"}</p></div><div><button type="button" disabled={busy === `repeat-${item.searchId}`} onClick={() => repeat(item.searchId)}>{busy === `repeat-${item.searchId}` ? "Обновляем…" : "Повторить поиск"}</button><button type="button" disabled={busy === item.searchId} onClick={() => removeHistory(item.searchId)}>Удалить</button></div></article>)}</div>}
      {cursor && <button type="button" disabled={busy === "more"} onClick={loadMore}>Показать ещё</button>}</section></>}
  </main>;
}
