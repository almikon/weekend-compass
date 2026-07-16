"use client";

import { useEffect, useMemo, useState } from "react";
import type { Activity, Destination, GeocodingResult, SearchResponse } from "@/lib/types";
import { formatDuration } from "@/lib/geo";
import { getAttractionsPresentation } from "@/lib/attractions-presentation";
import { createLocationSearch, type LocationSearchState } from "@/lib/location-search";

function isoDate(offsetDays: number) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function weatherIcon(code: number | null) {
  if (code === null) return "❔";
  if (code <= 1) return "☀️";
  if (code <= 3) return "⛅";
  if (code >= 95) return "⛈️";
  if (code >= 71 && code <= 77) return "🌨️";
  if (code >= 51) return "🌧️";
  return "🌫️";
}

export default function Home() {
  const [locationText, setLocationText] = useState("London");
  const [origin, setOrigin] = useState({ latitude: 51.5074, longitude: -0.1278 });
  const [locationSearchState, setLocationSearchState] = useState<LocationSearchState>({ status: "idle", results: [] });
  const [radiusKm, setRadiusKm] = useState(150);
  const [activity, setActivity] = useState<Activity>("nature");
  const [dates, setDates] = useState([isoDate(5), isoDate(6)]);
  const [minTemp, setMinTemp] = useState(14);
  const [maxRain, setMaxRain] = useState(35);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState("");
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const locationSearch = useMemo(() => createLocationSearch(), []);

  useEffect(() => () => locationSearch.cancel(), [locationSearch]);

  const dateLabel = useMemo(
    () => dates.map((date) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`))).join("–"),
    [dates],
  );

  function searchLocations(value: string) {
    setLocationText(value);
    locationSearch.search(value, setLocationSearchState);
  }

  function chooseLocation(item: GeocodingResult) {
    locationSearch.cancel();
    setLocationText([item.name, item.admin1, item.country].filter(Boolean).join(", "));
    setOrigin({ latitude: item.latitude, longitude: item.longitude });
    setLocationSearchState({ status: "idle", results: [] });
  }

  function useMyLocation() {
    locationSearch.cancel();
    setLocationSearchState({ status: "idle", results: [] });
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setOrigin({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocationText("Моё местоположение");
        setLocating(false);
      },
      () => {
        setError("Браузер не предоставил доступ к геолокации. Выберите город вручную.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResponse(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          originName: locationText,
          radiusKm,
          dates,
          activity,
          weatherPreferences: { minimumTemperature: minTemp, maximumRainProbability: maxRain, maximumWindSpeed: 35 },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Ошибка поиска");
      setResponse(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось выполнить поиск");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <section className="hero">
        <nav><div className="brand"><span>↗</span> Weekend Compass</div><div className="nav-note">Погода ведёт к приключениям</div></nav>
        <div className="hero-copy">
          <div className="eyebrow">УМНЫЙ ПОИСК ПОЕЗДОК</div>
          <h1>Найдём, где будет<br/><em>хорошо</em> в эти выходные</h1>
          <p>Сравниваем погоду, расстояние и интересные места — и предлагаем лучшие направления рядом с вами.</p>
        </div>
      </section>

      <section className="search-wrap">
        <form className="search-card" onSubmit={submit}>
          <div className="field location-field">
            <label>Откуда едем</label>
            <div className="input-row"><span>⌖</span><input value={locationText} onChange={(e) => searchLocations(e.target.value)} role="combobox" aria-autocomplete="list" aria-controls="location-suggestions" aria-expanded={locationSearchState.results.length > 0} autoComplete="off" /></div>
            {locationSearchState.results.length > 0 && <div className="suggestions" id="location-suggestions" role="listbox">{locationSearchState.results.map((item) => <button type="button" role="option" aria-selected="false" key={item.id} onClick={() => chooseLocation(item)}><b>{item.name}</b><small>{[item.admin1, item.country].filter(Boolean).join(", ")}</small></button>)}</div>}
            {locationSearchState.status === "loading" && <div className="location-status" role="status">Ищем город…</div>}
            {locationSearchState.status === "success" && locationSearchState.results.length === 0 && <div className="location-status" role="status">Город не найден</div>}
            {locationSearchState.status === "error" && <div className="location-status location-error" role="alert">{locationSearchState.message}</div>}
            <button className="geo-button" type="button" onClick={useMyLocation} disabled={locating}>{locating ? "Определяем…" : "Использовать геолокацию"}</button>
          </div>

          <div className="field">
            <label>Радиус поиска</label>
            <div className="range-value">до <strong>{radiusKm} км</strong></div>
            <input className="range" type="range" min="50" max="350" step="25" value={radiusKm} onChange={(e) => setRadiusKm(Number(e.target.value))} />
            <div className="range-labels"><span>50</span><span>200</span><span>350 км</span></div>
          </div>

          <div className="field">
            <label>Даты поездки</label>
            <div className="date-grid">
              <input type="date" value={dates[0]} min={isoDate(0)} onChange={(e) => setDates([e.target.value, dates[1]])} />
              <input type="date" value={dates[1]} min={dates[0]} onChange={(e) => setDates([dates[0], e.target.value])} />
            </div>
            <div className="date-hint">Выбрано: {dateLabel}</div>
          </div>

          <div className="field wide">
            <label>Как хочется отдохнуть</label>
            <div className="activity-grid">
              {([['nature','🌲','Природа'],['city','☕','Город'],['culture','🏛️','Культура']] as const).map(([value, icon, label]) => (
                <button type="button" className={activity === value ? "active" : ""} key={value} onClick={() => setActivity(value)}><span>{icon}</span>{label}</button>
              ))}
            </div>
          </div>

          <details className="preferences wide">
            <summary>Настроить предпочтения по погоде</summary>
            <div className="prefs-grid">
              <label>Минимальная температура <b>+{minTemp} °C</b><input type="range" min="0" max="28" value={minTemp} onChange={(e) => setMinTemp(Number(e.target.value))}/></label>
              <label>Максимальный риск дождя <b>{maxRain}%</b><input type="range" min="0" max="80" step="5" value={maxRain} onChange={(e) => setMaxRain(Number(e.target.value))}/></label>
            </div>
          </details>

          <button className="submit wide" disabled={loading}>{loading ? "Сравниваем прогнозы…" : "Найти направление →"}</button>
        </form>
      </section>

      {error && <div className="message error">{error}</div>}
      {response?.warnings.map((warning) => <div className="message warning" key={warning}>{warning}</div>)}

      {response && <section className="results">
        <div className="results-head"><div><div className="eyebrow">ЛУЧШИЕ ВАРИАНТЫ</div><h2>{response.destinations.length ? "Куда стоит поехать" : "Ничего не найдено"}</h2></div><span>{response.destinations.length} направлений</span></div>
        <div className="cards">{response.destinations.map((destination, index) => <DestinationCard key={destination.id} destination={destination} index={index}/>)}</div>
      </section>}

      <footer>Weekend Compass · MVP · Прогноз Open‑Meteo, геоданные OpenStreetMap, маршруты OSRM</footer>
    </main>
  );
}

function DestinationCard({ destination, index }: { destination: Destination; index: number }) {
  const attractionsPresentation = getAttractionsPresentation(destination.attractionsStatus);
  return <article className="destination-card">
    <div className="card-top">
      <div className="rank">{String(index + 1).padStart(2, "0")}</div>
      <div><h3>{destination.name}</h3><p>{destination.country}</p></div>
      <div className="score"><strong>{destination.score}</strong><span>/100</span></div>
    </div>
    <p className="summary">{destination.summary}</p>
    <div className="recommendation-explanation">
      <div className="reasons">
        {destination.explanation.reasons.slice(0, 2).map((reason) => <span key={reason}>✓ {reason}</span>)}
      </div>
      <p className="drawback">△ {destination.explanation.drawback}</p>
    </div>
    <div className="metrics"><div><span>{destination.routingSource === "routing-provider" ? "По дороге" : "Расстояние (оценка)"}</span><b>{destination.distanceKm} км</b></div><div><span>{destination.routingSource === "routing-provider" ? "В пути" : "В пути (оценка)"}</span><b>{formatDuration(destination.estimatedDriveMinutes)}</b></div><div><span>Погода</span><b>{destination.weatherScore}/100</b></div></div>
    <div className="forecast">{destination.weather.map((day) => <div key={day.date}><span>{new Intl.DateTimeFormat("ru-RU", { weekday: "short" }).format(new Date(`${day.date}T12:00:00`))}</span><i>{weatherIcon(day.weatherCode)}</i><b>{day.maxTemperature === null ? "—" : `${day.maxTemperature > 0 ? "+" : ""}${day.maxTemperature}°`}</b><small>{day.rainProbability === null ? "нет данных" : `дождь ${day.rainProbability}%`}</small></div>)}</div>
    <div className={`attractions ${destination.attractionsStatus}`}><h4>{attractionsPresentation.title}</h4><small>{attractionsPresentation.note}</small>{destination.attractions.slice(0,3).map((item) => <span key={item.name}>• {item.name}</span>)}</div>
    <a className="map-link" target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${destination.coordinates.latitude}&mlon=${destination.coordinates.longitude}#map=11/${destination.coordinates.latitude}/${destination.coordinates.longitude}`}>Открыть на карте ↗</a>
  </article>
}
