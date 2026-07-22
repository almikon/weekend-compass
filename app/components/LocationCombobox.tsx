"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { handleComboboxKey } from "../../lib/combobox-controller";
import { createLocationSearch, type LocationSearchState } from "../../lib/location-search";
import type { GeocodingResult } from "../../lib/types";

interface Props {
  value: string;
  error?: string;
  locating: boolean;
  onChange: (value: string) => void;
  onSelect: (location: GeocodingResult) => void;
  onGeolocate: () => void;
}

export function LocationCombobox({ value, error, locating, onChange, onSelect, onGeolocate }: Props) {
  const [state, setState] = useState<LocationSearchState>({ status: "idle", results: [] });
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dismissed, setDismissed] = useState(false);
  const search = useMemo(() => createLocationSearch(), []);
  const inputId = useId();
  const listId = `${inputId}-listbox`;
  const errorId = `${inputId}-error`;
  const statusId = `${inputId}-status`;
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const open = !dismissed && state.status === "success" && state.results.length > 0;

  useEffect(() => () => search.cancel(), [search]);
  useEffect(() => { optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" }); }, [activeIndex]);

  function change(next: string) {
    onChange(next);
    setDismissed(false);
    setActiveIndex(-1);
    search.search(next, setState);
  }

  function choose(item: GeocodingResult) {
    search.cancel();
    setState({ status: "idle", results: [] });
    setDismissed(true);
    setActiveIndex(-1);
    onSelect(item);
  }

  return <div className="field location-field">
    <label htmlFor={inputId}>Откуда едем</label>
    <div className={`input-row ${error ? "invalid" : ""}`}><span aria-hidden="true">⌖</span><input
      id={inputId}
      value={value}
      onChange={(event) => change(event.target.value)}
      onFocus={() => setDismissed(false)}
      onKeyDown={(event) => {
        const result = handleComboboxKey(event.key, activeIndex, state.results.length);
        if (["ArrowDown", "ArrowUp", "Escape"].includes(event.key) || (event.key === "Enter" && result.selectIndex !== null)) event.preventDefault();
        if (event.key === "Escape") setDismissed(true);
        else if (result.open) setDismissed(false);
        setActiveIndex(result.activeIndex);
        if (result.selectIndex !== null) choose(state.results[result.selectIndex]);
      }}
      role="combobox"
      aria-autocomplete="list"
      aria-controls={listId}
      aria-expanded={open}
      aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
      aria-invalid={Boolean(error)}
      aria-describedby={[error ? errorId : "", statusId].filter(Boolean).join(" ")}
      autoComplete="off"
    /></div>
    {open && <div className="suggestions" id={listId} role="listbox" aria-label="Найденные города">
      {state.results.map((item, index) => <button
        ref={(element) => { optionRefs.current[index] = element; }}
        id={`${listId}-option-${index}`}
        type="button"
        role="option"
        aria-selected={activeIndex === index}
        className={activeIndex === index ? "active-option" : ""}
        key={item.id}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(item)}
      ><b>{item.name}</b><small>{[item.admin1, item.country].filter(Boolean).join(", ")}</small></button>)}
    </div>}
    <div id={statusId} className="location-feedback" role="status" aria-live="polite">
      {state.status === "loading" && "Ищем город…"}
      {state.status === "success" && !state.results.length && "Город не найден"}
    </div>
    {state.status === "error" && <p className="field-error" role="alert">{state.message}</p>}
    {error && <p id={errorId} className="field-error">{error}</p>}
    <p className="geo-notice">После нажатия браузер запросит координаты только для поиска рядом. Можно ввести город вручную.</p><button className="geo-button" type="button" onClick={() => { search.cancel(); setState({ status: "idle", results: [] }); onGeolocate(); }} disabled={locating}>{locating ? "Определяем…" : "Использовать геолокацию"}</button>
  </div>;
}
