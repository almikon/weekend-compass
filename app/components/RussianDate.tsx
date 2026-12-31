"use client";

import { useId, useRef, useState } from "react";
import { displayDate, parseDate } from "@/lib/russian-date";
import styles from "./RussianDate.module.css";

const monthLabel = new Intl.DateTimeFormat("ru-RU", { month: "long", year: "numeric", timeZone: "UTC" });
const week = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

function monthStart(iso: string, offset = 0) {
  const start = new Date(`${iso.slice(0, 7)}-01`);
  start.setUTCMonth(start.getUTCMonth() + offset);
  return start.toISOString().slice(0, 10);
}

export function RussianDate({ label, value, min, max, onChange, error, compact }: {
  label: string; value: string; min: string; max?: string;
  onChange: (iso: string) => void; error?: string; compact?: boolean;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<string>();
  const [month, setMonth] = useState(() => monthStart(value || min));
  const next = monthStart(month, 1);
  const days = month === "9999-12-01" ? 31 : (Date.parse(next) - Date.parse(month)) / 86400000;
  const firstColumn = (new Date(month).getUTCDay() + 6) % 7 + 1;
  return <div>
    <label htmlFor={id} className={compact ? "sr-only" : styles.label}>{label}</label>
    <div className={styles.control}>
      <input id={id} inputMode="numeric" placeholder="ДД.ММ.ГГГГ" autoComplete="off"
        value={draft ?? displayDate(value)} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined}
        onChange={e => {
          setDraft(e.target.value);
          onChange(parseDate(e.target.value));
        }} onBlur={() => { if (value) setDraft(undefined); }}/>
      <button type="button" aria-label={compact ? `Открыть календарь: ${label}` : "Открыть календарь"} aria-haspopup="dialog" onClick={() => {
        setMonth(monthStart(value && value >= min && (!max || value <= max) ? value : min));
        dialog.current?.showModal();
      }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/>
        </svg>
      </button>
    </div>
    {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    <dialog ref={dialog} className={styles.calendar} aria-label={`Календарь: ${label}`}>
      <div className={styles.month}>
        <button type="button" aria-label="Предыдущий месяц" disabled={month <= monthStart(min)} onClick={() => setMonth(monthStart(month, -1))}>‹</button>
        <strong aria-live="polite">{monthLabel.format(new Date(month))}</strong>
        <button type="button" aria-label="Следующий месяц" disabled={month >= monthStart(max || "9999-12-31")} onClick={() => setMonth(next)}>›</button>
      </div>
      <div className={styles.grid}>
        {week.map(day => <span key={day}>{day}</span>)}
        {Array.from({ length: days }, (_, i) => {
          const iso = month.slice(0, 8) + String(i + 1).padStart(2, "0");
          return <button type="button" key={iso} style={i === 0 ? { gridColumnStart: firstColumn } : undefined}
            aria-label={displayDate(iso)} aria-pressed={iso === value} disabled={iso < min || !!max && iso > max}
            onClick={() => { setDraft(undefined); onChange(iso); dialog.current?.close(); }}>{i + 1}</button>;
        })}
      </div>
      <button type="button" onClick={() => dialog.current?.close()}>Закрыть</button>
    </dialog>
  </div>;
}
