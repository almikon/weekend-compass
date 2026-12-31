"use client";

import type { Activity, Transport } from "../../lib/types";
import type { FormErrors } from "../../lib/search-ui";
import { RussianDate } from "./RussianDate";

interface Props {
  radiusKm: number;
  maxTravelMinutes: number;
  transport: Transport;
  dates: [string, string];
  activity: Activity;
  minimumTemperature: number;
  maximumRainProbability: number;
  maximumWindSpeed: number;
  minDate: string;
  maxDate: string;
  errors: FormErrors;
  onRadiusChange: (value: number) => void;
  onMaxTravelMinutesChange: (value: number) => void;
  onTransportChange: (value: Transport) => void;
  onDatesChange: (value: [string, string]) => void;
  onActivityChange: (value: Activity) => void;
  onMinimumTemperatureChange: (value: number) => void;
  onMaximumRainProbabilityChange: (value: number) => void;
  onMaximumWindSpeedChange: (value: number) => void;
}

export function TripSettings(props: Props) {
  const activities: Array<[Activity, string, string]> = [["nature", "🌲", "Природа"], ["city", "☕", "Город"], ["culture", "🏛️", "Культура"]];
  return <>
    <fieldset className="field date-field">
      <legend>Даты поездки</legend>
      <div className="date-grid">
        <RussianDate compact label="Дата начала" value={props.dates[0]} min={props.minDate} max={props.maxDate}
          onChange={date => props.onDatesChange([date, props.dates[1]])} error={props.errors.startDate}/>
        <RussianDate compact label="Дата окончания" value={props.dates[1]} min={props.minDate} max={props.maxDate}
          onChange={date => props.onDatesChange([props.dates[0], date])} error={props.errors.endDate}/>
      </div>
    </fieldset>
    <fieldset className="field activity-field">
      <legend>Как хочется отдохнуть</legend>
      <div className="activity-grid">
        {activities.map(([value, icon, label]) => <button type="button" aria-pressed={props.activity === value} className={props.activity === value ? "active" : ""} key={value} onClick={() => props.onActivityChange(value)}><span aria-hidden="true">{icon}</span>{label}</button>)}
      </div>
    </fieldset>
    <details className="preferences">
      <summary>Ещё настройки <span>до {props.radiusKm} км · до {Math.round(props.maxTravelMinutes / 30) / 2} ч</span></summary>
      <div className="prefs-grid settings-grid">
        <label htmlFor="radius">Радиус поиска <b>{props.radiusKm} км</b><input id="radius" className="range" type="range" min="30" max="500" step="10" value={props.radiusKm} onChange={(event) => props.onRadiusChange(Number(event.target.value))} aria-describedby={props.errors.radiusKm ? "radius-error" : undefined}/>{props.errors.radiusKm && <span id="radius-error" className="field-error">{props.errors.radiusKm}</span>}</label>
        <label htmlFor="transport">Транспорт<select id="transport" value={props.transport} onChange={(event) => props.onTransportChange(event.target.value as Transport)}><option value="any">Любой</option><option value="car">Автомобиль</option><option value="public_transport">Общественный транспорт</option></select></label>
        <label htmlFor="max-travel">Максимум в пути <b>{props.maxTravelMinutes} мин</b><input id="max-travel" className="range" type="range" min="30" max="720" step="30" value={props.maxTravelMinutes} onChange={(event) => props.onMaxTravelMinutesChange(Number(event.target.value))}/>{props.errors.maxTravelMinutes && <span className="field-error">{props.errors.maxTravelMinutes}</span>}</label>
        <label htmlFor="min-temperature">Минимальная температура <b>{props.minimumTemperature > 0 ? "+" : ""}{props.minimumTemperature} °C</b><input id="min-temperature" type="range" min="-20" max="40" value={props.minimumTemperature} onChange={(event) => props.onMinimumTemperatureChange(Number(event.target.value))}/>{props.errors.minimumTemperature && <span className="field-error">{props.errors.minimumTemperature}</span>}</label>
        <label htmlFor="max-rain">Максимальный риск дождя <b>{props.maximumRainProbability}%</b><input id="max-rain" type="range" min="0" max="100" step="5" value={props.maximumRainProbability} onChange={(event) => props.onMaximumRainProbabilityChange(Number(event.target.value))}/>{props.errors.maximumRainProbability && <span className="field-error">{props.errors.maximumRainProbability}</span>}</label>
        <label htmlFor="max-wind">Максимальный ветер <b>{props.maximumWindSpeed} км/ч</b><input id="max-wind" type="range" min="0" max="100" step="5" value={props.maximumWindSpeed} onChange={(event) => props.onMaximumWindSpeedChange(Number(event.target.value))}/>{props.errors.maximumWindSpeed && <span className="field-error">{props.errors.maximumWindSpeed}</span>}</label>
      </div>
    </details>
  </>;
}
