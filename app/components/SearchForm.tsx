"use client";

import { useEffect, useRef, useState } from "react";
import { LocationCombobox } from "./LocationCombobox";
import { TripSettings } from "./TripSettings";
import { FORECAST_HORIZON_DAYS, validateSearchForm, type FormErrors, type SearchFormValues } from "../../lib/search-ui";
import type { GeocodingResult, SearchRequest } from "../../lib/types";
import { createSearchIdentity } from "../../lib/client-analytics";

function isoDate(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

interface Props { loading: boolean; onSubmit: (request: SearchRequest) => void; }

export function SearchForm({ loading, onSubmit }: Props) {
  const edited = useRef(false);
  const [values, setValues] = useState<SearchFormValues>({
    origin: { latitude: 51.5074, longitude: -0.1278 }, originName: "London", radiusKm: 150, maxTravelMinutes: 180, transport: "any",
    dates: [isoDate(5), isoDate(6)], activity: "nature", minimumTemperature: 14, maximumRainProbability: 35, maximumWindSpeed: 35,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/profile", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data: { preferences?: { transport: SearchFormValues["transport"]; maxTravelMinutes: number; maxDistanceKm: number; activities: SearchFormValues["activity"][]; minimumTemperature: number; maximumRainProbability: number; maximumWindSpeed: number } } | null) => {
        if (!data?.preferences || edited.current) return;
        setValues((current) => ({
          ...current,
          radiusKm: data.preferences!.maxDistanceKm,
          maxTravelMinutes: data.preferences!.maxTravelMinutes,
          transport: data.preferences!.transport,
          activity: data.preferences!.activities[0] ?? current.activity,
          minimumTemperature: data.preferences!.minimumTemperature,
          maximumRainProbability: data.preferences!.maximumRainProbability,
          maximumWindSpeed: data.preferences!.maximumWindSpeed,
        }));
      }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  function update<K extends keyof SearchFormValues>(key: K, value: SearchFormValues[K]) {
    edited.current = true;
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, origin: key === "originName" ? undefined : current.origin }));
  }

  function selectLocation(item: GeocodingResult) {
    setValues((current) => ({ ...current, originName: [item.name, item.admin1, item.country].filter(Boolean).join(", "), origin: { latitude: item.latitude, longitude: item.longitude } }));
    setErrors((current) => ({ ...current, origin: undefined }));
  }

  function geolocate() {
    setLocating(true);
    navigator.geolocation.getCurrentPosition((position) => {
      setValues((current) => ({ ...current, originName: "Моё местоположение", origin: { latitude: position.coords.latitude, longitude: position.coords.longitude } }));
      setErrors((current) => ({ ...current, origin: undefined }));
      setLocating(false);
    }, () => {
      setErrors((current) => ({ ...current, origin: "Браузер не предоставил доступ к геолокации. Выберите город вручную." }));
      setLocating(false);
    }, { enableHighAccuracy: false, timeout: 10000 });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors = validateSearchForm(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true'], .invalid input")?.focus());
      return;
    }
    onSubmit({ ...createSearchIdentity(), origin: values.origin!, originName: values.originName, radiusKm: values.radiusKm, maxTravelMinutes: values.maxTravelMinutes, transport: values.transport, dates: values.dates, activity: values.activity, weatherPreferences: { minimumTemperature: values.minimumTemperature, maximumRainProbability: values.maximumRainProbability, maximumWindSpeed: values.maximumWindSpeed } });
  }

  return <form className="search-card" onSubmit={submit} noValidate>
    <div className="quick-search">
      <LocationCombobox value={values.originName} error={errors.origin} locating={locating} onChange={(value) => { setValues((current) => ({ ...current, originName: value, origin: null })); setErrors((current) => ({ ...current, origin: undefined })); }} onSelect={selectLocation} onGeolocate={geolocate}/>
      <TripSettings radiusKm={values.radiusKm} maxTravelMinutes={values.maxTravelMinutes} transport={values.transport} dates={values.dates} activity={values.activity} minimumTemperature={values.minimumTemperature} maximumRainProbability={values.maximumRainProbability} maximumWindSpeed={values.maximumWindSpeed} minDate={isoDate(0)} maxDate={isoDate(FORECAST_HORIZON_DAYS - 1)} errors={errors} onRadiusChange={(value) => update("radiusKm", value)} onMaxTravelMinutesChange={(value) => update("maxTravelMinutes", value)} onTransportChange={(value) => update("transport", value)} onDatesChange={(value) => update("dates", value)} onActivityChange={(value) => update("activity", value)} onMinimumTemperatureChange={(value) => update("minimumTemperature", value)} onMaximumRainProbabilityChange={(value) => update("maximumRainProbability", value)} onMaximumWindSpeedChange={(value) => update("maximumWindSpeed", value)}/>
      <button className="submit" disabled={loading}>{loading ? "Ищем…" : "Найти направление"}<span aria-hidden="true">→</span></button>
    </div>
  </form>;
}
