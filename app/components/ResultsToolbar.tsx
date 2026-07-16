import type { ResultViewOptions, SortMode } from "@/lib/search-ui";

interface Props { options: ResultViewOptions; total: number; shown: number; onChange: (value: ResultViewOptions) => void; }

export function ResultsToolbar({ options, total, shown, onChange }: Props) {
  return <div className="results-toolbar" aria-label="Сортировка и фильтры">
    <label htmlFor="result-sort">Сортировать
      <select id="result-sort" value={options.sort} onChange={(event) => onChange({ ...options, sort: event.target.value as SortMode })}>
        <option value="score">По рейтингу</option><option value="duration">По времени в пути</option><option value="distance">По расстоянию</option>
      </select>
    </label>
    <div className="filter-list">
      <label><input type="checkbox" checked={options.requireForecast} onChange={(event) => onChange({ ...options, requireForecast: event.target.checked })}/> Есть прогноз</label>
      <label><input type="checkbox" checked={options.requireLiveRoute} onChange={(event) => onChange({ ...options, requireLiveRoute: event.target.checked })}/> Маршрут рассчитан</label>
    </div>
    <span className="result-count" role="status">Показано {shown} из {total}</span>
  </div>;
}
