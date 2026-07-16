"use client";

import type { Activity } from "../../lib/types";
import type { FormErrors } from "../../lib/search-ui";

interface Props {
  radiusKm: number;
  dates: [string, string];
  activity: Activity;
  minimumTemperature: number;
  maximumRainProbability: number;
  minDate: string;
  maxDate: string;
  errors: FormErrors;
  onRadiusChange: (value: number) => void;
  onDatesChange: (value: [string, string]) => void;
  onActivityChange: (value: Activity) => void;
  onMinimumTemperatureChange: (value: number) => void;
  onMaximumRainProbabilityChange: (value: number) => void;
}

export function TripSettings(props: Props) {
  const activities: Array<[Activity, string, string]> = [["nature", "🌲", "Природа"], ["city", "☕", "Город"], ["culture", "🏛️", "Культура"]];
  return <>
    <div className="field">
      <label htmlFor="radius">Радиус поиска</label>
      <div className="range-value">до <strong>{props.radiusKm} км</strong></div>
      <input id="radius" className="range" type="range" min="30" max="500" step="10" value={props.radiusKm} onChange={(event) => props.onRadiusChange(Number(event.target.value))} aria-describedby={props.errors.radiusKm ? "radius-error" : undefined}/>
      <div className="range-labels" aria-hidden="true"><span>30</span><span>250</span><span>500 км</span></div>
      {props.errors.radiusKm && <p id="radius-error" className="field-error">{props.errors.radiusKm}</p>}
    </div>
    <fieldset className="field date-field">
      <legend>Даты поездки</legend>
      <div className="date-grid">
        <div><label htmlFor="start-date" className="sr-only">Дата начала</label><input id="start-date" type="date" value={props.dates[0]} min={props.minDate} max={props.maxDate} onChange={(event) => props.onDatesChange([event.target.value, props.dates[1]])} aria-invalid={Boolean(props.errors.startDate)} aria-describedby={props.errors.startDate ? "start-date-error" : undefined}/>{props.errors.startDate && <p id="start-date-error" className="field-error">{props.errors.startDate}</p>}</div>
        <div><label htmlFor="end-date" className="sr-only">Дата окончания</label><input id="end-date" type="date" value={props.dates[1]} min={props.minDate} max={props.maxDate} onChange={(event) => props.onDatesChange([props.dates[0], event.target.value])} aria-invalid={Boolean(props.errors.endDate)} aria-describedby={props.errors.endDate ? "end-date-error" : undefined}/>{props.errors.endDate && <p id="end-date-error" className="field-error">{props.errors.endDate}</p>}</div>
      </div>
    </fieldset>
    <fieldset className="field wide activity-field">
      <legend>Как хочется отдохнуть</legend>
      <div className="activity-grid">
        {activities.map(([value, icon, label]) => <button type="button" aria-pressed={props.activity === value} className={props.activity === value ? "active" : ""} key={value} onClick={() => props.onActivityChange(value)}><span aria-hidden="true">{icon}</span>{label}</button>)}
      </div>
    </fieldset>
    <details className="preferences wide">
      <summary>Настроить предпочтения по погоде</summary>
      <div className="prefs-grid">
        <label htmlFor="min-temperature">Минимальная температура <b>{props.minimumTemperature > 0 ? "+" : ""}{props.minimumTemperature} °C</b><input id="min-temperature" type="range" min="-20" max="40" value={props.minimumTemperature} onChange={(event) => props.onMinimumTemperatureChange(Number(event.target.value))}/>{props.errors.minimumTemperature && <span className="field-error">{props.errors.minimumTemperature}</span>}</label>
        <label htmlFor="max-rain">Максимальный риск дождя <b>{props.maximumRainProbability}%</b><input id="max-rain" type="range" min="0" max="100" step="5" value={props.maximumRainProbability} onChange={(event) => props.onMaximumRainProbabilityChange(Number(event.target.value))}/>{props.errors.maximumRainProbability && <span className="field-error">{props.errors.maximumRainProbability}</span>}</label>
      </div>
    </details>
  </>;
}
