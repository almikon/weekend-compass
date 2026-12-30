"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SearchForm } from "./components/SearchForm";
import { SearchStatus } from "./components/SearchStatus";
import { ResultsToolbar } from "./components/ResultsToolbar";
import { ResultsList } from "./components/ResultsList";
import { MapComparison } from "./components/MapComparison";
import { RecommendationFeedback } from "./components/RecommendationFeedback";
import { getSearchPhase, selectDestinations, type ResultViewOptions, type SearchPhase } from "@/lib/search-ui";
import { selectedDestinationId as resolveSelectedDestinationId } from "@/lib/map-comparison";
import type { SearchRequest, SearchResponse } from "@/lib/types";
import { trackClientEvent } from "@/lib/client-analytics";
import { AccountControl } from "./components/AccountControl";
import { ConsentControl } from "./components/ConsentControl";
import { analyticsConsent } from "@/lib/consent";
import Link from "next/link";

export default function Home() {
  const [phase, setPhase] = useState<SearchPhase>("initial");
  const [error, setError] = useState("");
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [successfulRequest, setSuccessfulRequest] = useState<SearchRequest | null>(null);
  const [selectedDestinationId, setSelectedDestinationId] = useState<string | null>(null);
  const [viewOptions, setViewOptions] = useState<ResultViewOptions>({ sort: "score", requireForecast: false, requireLiveRoute: false });
  const requestRef = useRef<{ controller: AbortController; generation: number } | null>(null);
  const generationRef = useRef(0);
  const resultsHeadingRef = useRef<HTMLHeadingElement>(null);
  const visibleDestinations = useMemo(() => response ? selectDestinations(response.destinations, viewOptions) : [], [response, viewOptions]);

  useEffect(() => () => requestRef.current?.controller.abort(), []);
  useEffect(() => {
    const stored = sessionStorage.getItem("weekend-compass.repeated-search");
    if (!stored) return;
    sessionStorage.removeItem("weekend-compass.repeated-search");
    try {
      const value = JSON.parse(stored) as { request: SearchRequest; response: SearchResponse };
      queueMicrotask(() => { setSuccessfulRequest(value.request); setResponse(value.response); setPhase(getSearchPhase(value.response)); });
    } catch { /* Ignore an incompatible client snapshot. */ }
  }, []);
  const effectiveSelectedDestinationId = resolveSelectedDestinationId(selectedDestinationId, visibleDestinations);

  const selectDestination = useCallback((id: string, focusCard = false) => {
    setSelectedDestinationId(id);
    if (successfulRequest) trackClientEvent({ eventName: "destination_selected", searchId: successfulRequest.searchId, destinationId: id });
    if (focusCard) requestAnimationFrame(() => document.getElementById(`destination-card-${id}`)?.focus());
  }, [successfulRequest]);

  async function submit(request: SearchRequest) {
    requestRef.current?.controller.abort();
    const controller = new AbortController();
    const generation = ++generationRef.current;
    requestRef.current = { controller, generation };
    setPhase("loading");
    setError("");
    setResponse(null);
    setSuccessfulRequest(null);
    setSelectedDestinationId(null);
    try {
      const result = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json", "X-Analytics-Consent": analyticsConsent() ? "granted" : "denied" }, body: JSON.stringify(request), signal: controller.signal });
      const data: SearchResponse | { error?: string } = await result.json();
      if (!result.ok) throw new Error("error" in data ? data.error || "Ошибка поиска" : "Ошибка поиска");
      if (generation !== generationRef.current || controller.signal.aborted) return;
      const nextResponse = data as SearchResponse;
      setResponse(nextResponse);
      setSuccessfulRequest(request);
      setPhase(getSearchPhase(nextResponse));
      requestAnimationFrame(() => resultsHeadingRef.current?.focus());
    } catch (caught) {
      if (controller.signal.aborted || generation !== generationRef.current) return;
      setResponse(null);
      setError(caught instanceof Error ? caught.message : "Не удалось выполнить поиск");
      setPhase("error");
    } finally {
      if (requestRef.current?.generation === generation) requestRef.current = null;
    }
  }

  return <main>
    <section className="hero">
      <nav aria-label="Основная навигация"><Link className="brand" href="/" aria-label="Weekend Compass — на главную"><span aria-hidden="true">↗</span> Weekend Compass</Link><AccountControl/></nav>
      <div className="hero-copy"><div className="eyebrow">ПОЕЗДКА НА ВЫХОДНЫЕ</div><h1>Куда поехать,<br/>чтобы было <em>хорошо</em></h1><p>Один поиск сравнит погоду, дорогу и места вокруг.</p>
        <Link className="trip-link" href="/trip" prefetch={false}>Поездка на день по приглашению →</Link>
      </div>
    </section>
    <section className="search-wrap" aria-label="Параметры поиска"><SearchForm loading={phase === "loading"} onSubmit={submit}/></section>
    <div className="state-wrap"><SearchStatus phase={phase} error={error} warnings={response?.warnings}/></div>
    {response && response.destinations.length > 0 && <section className="results" aria-labelledby="results-title">
      <div className="results-head"><div><div className="eyebrow">ПОДХОДЯЩИЕ ВАРИАНТЫ</div><h2 id="results-title" ref={resultsHeadingRef} tabIndex={-1}>Куда стоит поехать</h2></div><p>Сначала — самый сбалансированный вариант.</p></div>
      <ResultsToolbar options={viewOptions} total={response.destinations.length} shown={visibleDestinations.length} onChange={setViewOptions}/>
      {successfulRequest && visibleDestinations.length > 0 && <MapComparison
        origin={successfulRequest.origin}
        destinations={visibleDestinations}
        selectedId={effectiveSelectedDestinationId}
        onSelect={selectDestination}
      />}
      <ResultsList searchId={response.searchId} origin={successfulRequest?.origin} destinations={visibleDestinations} selectedId={effectiveSelectedDestinationId} onSelect={selectDestination}/>
      <RecommendationFeedback searchId={response.searchId}/>
    </section>}
    <footer><div>Данные: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open‑Meteo</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> · <a href="https://project-osrm.org/" target="_blank" rel="noreferrer">OSRM</a> · <a href="https://opentripmap.io/" target="_blank" rel="noreferrer">OpenTripMap</a></div><div><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/cookies">Cookies</a></div><ConsentControl/></footer>
  </main>;
}
