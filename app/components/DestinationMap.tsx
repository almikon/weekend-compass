"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import {
  AttributionControl,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
} from "maplibre-gl";
import { calculateMapBounds, DEFAULT_MAP_STYLE_URL, limitMapDestinations } from "@/lib/map-comparison";
import type { Coordinates, Destination } from "@/lib/types";

const ROUTE_SOURCE_ID = "selected-route";
const ROUTE_LAYER_ID = "selected-route-line";

export function isMapSupported(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export function DestinationMap({
  origin,
  destinations,
  selectedId,
  onSelect,
  onError,
}: {
  origin: Coordinates;
  destinations: Pick<Destination, "id" | "name" | "coordinates" | "routingSource" | "routeGeometry">[];
  selectedId: string | null;
  onSelect?: (id: string, focusCard?: boolean) => void;
  onError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const destinationElementsRef = useRef(new globalThis.Map<string, HTMLButtonElement>());
  const [loaded, setLoaded] = useState(false);
  const [nearby, setNearby] = useState(false);

  useEffect(() => {
    if (!containerRef.current) return;
    let ready = false;
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: containerRef.current,
        style: process.env.NEXT_PUBLIC_MAP_STYLE_URL || DEFAULT_MAP_STYLE_URL,
        center: [origin.longitude, origin.latitude],
        zoom: 7,
        attributionControl: false,
      });
      mapRef.current = map;
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      map.addControl(new AttributionControl({ compact: false }), "bottom-right");
      map.once("load", () => {
        ready = true;
        setLoaded(true);
      });
      map.once("error", () => {
        if (!ready) onError();
      });
    } catch {
      onError();
      return;
    }
    return () => {
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      mapRef.current = null;
      map.remove();
    };
  }, [onError, origin.latitude, origin.longitude]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    destinationElementsRef.current.clear();

    const originElement = document.createElement("div");
    originElement.className = "origin-marker";
    originElement.setAttribute("role", "img");
    originElement.setAttribute("aria-label", "Исходная точка поездки");
    markersRef.current.push(new Marker({ element: originElement }).setLngLat([origin.longitude, origin.latitude]).addTo(map));

    const shown = limitMapDestinations(destinations);
    shown.forEach((destination, index) => {
      const element = document.createElement(onSelect ? "button" : "div");
      element.className = "destination-marker";
      const label = document.createElement("span");
      label.textContent = !onSelect && destination.id === "parking" ? "P" : String(index + 1);
      element.append(label);
      if (onSelect && element instanceof HTMLButtonElement) {
        element.type = "button";
        element.setAttribute("aria-label", `Выбрать направление ${destination.name}`);
        element.addEventListener("click", () => onSelect(destination.id, true));
        destinationElementsRef.current.set(destination.id, element);
      } else {
        element.setAttribute("role", "img");
        element.setAttribute("aria-label", destination.name);
      }
      const samePoint = shown.filter(item => item.coordinates.latitude === destination.coordinates.latitude &&
        item.coordinates.longitude === destination.coordinates.longitude);
      const offset = (samePoint.indexOf(destination) - (samePoint.length - 1) / 2) * 36;
      markersRef.current.push(new Marker({ element, anchor: "bottom", offset: [offset, 0] })
        .setLngLat([destination.coordinates.longitude, destination.coordinates.latitude])
        .addTo(map));
    });

    const points = shown.map(item => item.coordinates);
    const bounds = calculateMapBounds(nearby ? points : [origin, ...points]);
    if (bounds) map.fitBounds([bounds.southWest, bounds.northEast], { padding: 54, maxZoom: nearby ? 17 : 11, duration: 0 });
  }, [destinations, loaded, onSelect, origin, nearby]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded) return;
    destinationElementsRef.current.forEach((element, id) => {
      element.classList.toggle("selected", id === selectedId);
      element.setAttribute("aria-pressed", String(id === selectedId));
    });
    const selected = destinations.find((item) => item.id === selectedId);
    if (selected && onSelect) map.easeTo({ center: [selected.coordinates.longitude, selected.coordinates.latitude], duration: 350 });

    if (map.getLayer(ROUTE_LAYER_ID)) map.removeLayer(ROUTE_LAYER_ID);
    if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
    if (selected?.routingSource === "routing-provider" && selected.routeGeometry?.length) {
      map.addSource(ROUTE_SOURCE_ID, {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: selected.routeGeometry.map((point) => [point.longitude, point.latitude]),
          },
        },
      });
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: "line",
        source: ROUTE_SOURCE_ID,
        paint: { "line-color": "#ff7657", "line-width": 4, "line-opacity": 0.9 },
      });
    }
  }, [destinations, loaded, selectedId, onSelect]);

  return <section className="map-shell" aria-labelledby="map-comparison-title">
    <div className="map-heading">{onSelect ? <><div><div className="eyebrow">СРАВНЕНИЕ НА КАРТЕ</div><h3 id="map-comparison-title">Направления относительно старта</h3></div><p>Выберите маркер или карточку. Линия показывается только для реального маршрута OSRM.</p></> :
      <><h3 id="map-comparison-title">Карта поездки</h3><p>P — парковка, номера — порядок посещения. {destinations.some(d => d.routeGeometry?.length) ? "Линия — путь до парковки." : "Маршрут на карте недоступен."}</p></>}</div>
    {!onSelect && <button type="button" className="secondary-button" onClick={() => setNearby(v => !v)}>
      {nearby ? "Весь маршрут" : "Приблизить остановки"}
    </button>}
    <div ref={containerRef} className="destination-map" role="region" aria-label="Интерактивная карта исходной точки и рекомендованных направлений"/>
    <p className="map-accessibility-note">Для выхода из управления картой нажмите Tab.</p>
  </section>;
}
