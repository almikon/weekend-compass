import type { SearchPhase } from "../../lib/search-ui";

interface Props { phase: SearchPhase; error?: string; warnings?: string[]; }

export function SearchStatus({ phase, error, warnings = [] }: Props) {
  if (phase === "initial") return <section className="search-state initial-state" aria-label="Подсказка"><h2>Начните с города и дат</h2><p>Мы сравним прогноз, дорогу и интересные места без необходимости открывать карту.</p></section>;
  if (phase === "loading") return <section className="search-state loading-state" role="status" aria-live="polite"><span className="spinner" aria-hidden="true"/><div><h2>Подбираем направления</h2><p>Запрашиваем актуальные данные. Обычно это занимает несколько секунд.</p></div></section>;
  if (phase === "error") return <section className="search-state error-state" role="alert"><h2>Поиск не завершён</h2><p>{error || "Не удалось подобрать направления. Попробуйте ещё раз."}</p></section>;
  if (phase === "empty") return <section className="search-state empty-state" role="status"><h2>Подходящих направлений не найдено</h2><p>Попробуйте увеличить радиус, изменить даты или ослабить погодные предпочтения.</p>{warnings.map((warning) => <p className="state-note" key={warning}>{warning}</p>)}</section>;
  if (phase === "partial" || phase === "fallback") return <section className={`search-state ${phase}-state`} role="status" aria-live="polite"><h2>{phase === "fallback" ? "Показаны резервные варианты" : "Часть данных приблизительная"}</h2><p>{phase === "fallback" ? "Основной источник городов недоступен. Такие варианты отмечены в карточках." : "Рекомендации доступны, но некоторые источники вернули неполные данные."}</p>{warnings.map((warning) => <p className="state-note" key={warning}>{warning}</p>)}</section>;
  return null;
}
