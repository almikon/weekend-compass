import { formatDuration } from "@/lib/geo";
import { getAttractionsPresentation } from "@/lib/attractions-presentation";
import { buildOpenStreetMapRouteUrl } from "@/lib/map-comparison";
import type { Coordinates, Destination } from "@/lib/types";
import { trackClientEvent } from "@/lib/client-analytics";
import { FavoriteButton } from "./FavoriteButton";

function weatherIcon(code: number | null) {
  if (code === null) return "◇";
  if (code <= 1) return "☀️";
  if (code <= 3) return "⛅";
  if (code >= 95) return "⛈️";
  if (code >= 71 && code <= 77) return "🌨️";
  if (code >= 51) return "🌧️";
  return "🌫️";
}

export function DestinationCard({ searchId, origin, destination, index, selected, onSelect }: {
  searchId: string;
  origin?: Coordinates;
  destination: Destination;
  index: number;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const attractions = getAttractionsPresentation(destination.attractionsStatus);
  const approximateRoute = destination.routingSource === "estimate";
  return <article
    id={`destination-card-${destination.id}`}
    className={`destination-card${selected ? " selected" : ""}`}
    aria-labelledby={`destination-${destination.id}`}
    tabIndex={-1}
  >
    <div className="card-top"><div className="rank" aria-label={`Место ${index + 1}`}>{String(index + 1).padStart(2, "0")}</div><div><h3 id={`destination-${destination.id}`}>{destination.name}</h3><p>{destination.country}</p></div><div className="score" aria-label={`Итоговый рейтинг ${destination.score} из 100`}><strong>{destination.score}</strong><span>/100</span></div></div>
    <div className="data-badges">
      {destination.source === "fallback" && <span className="data-badge fallback-badge">Резервный список городов</span>}
      {approximateRoute && <span className="data-badge estimate-badge">Маршрут приблизительный</span>}
    </div>
    <p className="summary">{destination.summary}</p>
    <div className="metrics"><div><span>{approximateRoute ? "Расстояние (оценка)" : "По дороге"}</span><b>≈ {destination.distanceKm} км</b></div><div><span>{approximateRoute ? "В пути (оценка)" : "В пути"}</span><b>≈ {formatDuration(destination.estimatedDriveMinutes)}</b></div><div><span>Погода</span><b>{destination.weatherScore}/100</b></div></div>
    <div className="forecast" aria-label="Прогноз погоды">{destination.weather.map((day) => <div key={day.date}><span>{new Intl.DateTimeFormat("ru-RU", { weekday: "short" }).format(new Date(`${day.date}T12:00:00`))}</span><i aria-hidden="true">{weatherIcon(day.weatherCode)}</i><b>{day.maxTemperature === null ? "—" : `${day.maxTemperature > 0 ? "+" : ""}${day.maxTemperature}°`}</b><small>{day.rainProbability === null ? "нет данных" : `дождь ${day.rainProbability}%`}</small></div>)}</div>
    <div className={`attractions ${destination.attractionsStatus}`}><h4>{attractions.title}</h4><small>{attractions.note}</small>{destination.attractions.slice(0, 3).map((item) => <span key={item.name}>• {item.name}</span>)}</div>
    <details className="card-details"><summary>Почему этот вариант</summary><div className="recommendation-explanation"><div className="reasons">{destination.explanation.reasons.map((reason) => <span key={reason}>✓ {reason}</span>)}</div><p className="drawback"><b>Стоит учесть:</b> {destination.explanation.drawback}</p></div><div className="score-breakdown" aria-label="Состав рейтинга">
      {([['Погода', destination.scoreBreakdown.weather, destination.scoreBreakdown.weighted.weather], ['Места', destination.scoreBreakdown.attractions, destination.scoreBreakdown.weighted.attractions], ['Дорога', destination.scoreBreakdown.travel, destination.scoreBreakdown.weighted.travel], ['Предпочтения', destination.scoreBreakdown.preference, destination.scoreBreakdown.weighted.preference]] as const).map(([label, raw, weighted]) => <div key={label}><span>{label}</span><b>{raw}/100</b><small>вклад {weighted}</small></div>)}
    </div></details>
    <div className="card-actions">
      <FavoriteButton searchId={searchId} destinationId={destination.id}/>
      <button className="map-select" type="button" aria-pressed={selected} onClick={() => onSelect(destination.id)}>{selected ? "Выбрано на карте" : "Выбрать на карте"}</button>
      {origin && <a className="map-link" target="_blank" rel="noreferrer" onClick={() => {
        trackClientEvent({ eventName: "destination_opened", searchId, destinationId: destination.id });
        trackClientEvent({ eventName: "route_opened", searchId, destinationId: destination.id });
      }} href={buildOpenStreetMapRouteUrl(origin, destination.coordinates)}>Открыть маршрут ↗<span className="sr-only">: {destination.name}</span></a>}
    </div>
  </article>;
}
