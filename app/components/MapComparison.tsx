"use client";

import { useCallback, useState } from "react";
import type { Coordinates, Destination } from "@/lib/types";
import { loadOptionalMap } from "../../lib/map-comparison";

type MapModule = typeof import("./DestinationMap");
type MapState = "idle" | "loading" | "ready" | "error" | "unsupported";

export function MapComparison({
  origin,
  destinations,
  selectedId,
  onSelect,
}: {
  origin: Coordinates;
  destinations: Destination[];
  selectedId: string | null;
  onSelect: (id: string, focusCard?: boolean) => void;
}) {
  const [state, setState] = useState<MapState>("idle");
  const [module, setModule] = useState<MapModule | null>(null);
  const [attempt, setAttempt] = useState(0);

  async function loadMap() {
    setState("loading");
    const result = await loadOptionalMap(() => import("./DestinationMap"));
    if (result.state === "ready") {
      setModule(result.module);
      setAttempt((value) => value + 1);
      setState("ready");
      return;
    }
    setState(result.state);
  }

  const handleRuntimeError = useCallback(() => {
    setModule(null);
    setState("error");
  }, []);

  if (state === "idle") return <section className="map-shell map-prompt" aria-labelledby="map-comparison-title">
    <div><div className="eyebrow">СРАВНЕНИЕ НА КАРТЕ</div><h3 id="map-comparison-title">Посмотреть направления рядом</h3><p>Карта необязательна: все варианты и действия доступны в карточках ниже.</p></div>
    <button className="map-toggle" type="button" onClick={loadMap}>Показать карту</button>
  </section>;

  if (state === "loading") return <section className="map-shell map-state" aria-live="polite"><span className="spinner" aria-hidden="true"/><p>Загружаем интерактивную карту…</p></section>;

  if (state === "error") return <section className="map-shell map-state" role="alert"><div><h3>Карта не загрузилась</h3><p>Список направлений продолжает работать. Можно повторить попытку.</p></div><button className="map-toggle" type="button" onClick={loadMap}>Повторить</button></section>;

  if (state === "unsupported") return <section className="map-shell map-state" role="status"><div><h3>Карта недоступна в этом браузере</h3><p>Для неё требуется WebGL. Выберите направление в списке и откройте маршрут внешней ссылкой.</p></div></section>;

  if (!module) return null;
  const DestinationMap = module.DestinationMap;
  return <DestinationMap
    key={attempt}
    origin={origin}
    destinations={destinations}
    selectedId={selectedId}
    onSelect={onSelect}
    onError={handleRuntimeError}
  />;
}
