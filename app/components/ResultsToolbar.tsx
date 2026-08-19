import type { ResultViewOptions, SortMode } from "@/lib/search-ui";

interface Props { options: ResultViewOptions; total: number; shown: number; onChange: (value: ResultViewOptions) => void; }

export function ResultsToolbar({ options, total, shown, onChange }: Props) {
  return <div className="results-toolbar" aria-label="Сортировка и фильтры">
    <label htmlFor="result-sort"><span className="sr-only">Сортировать</span>
      <select id="result-sort" value={options.sort} onChange={(event) => onChange({ ...options, sort: event.target.value as SortMode })}>
        <option value="score">Сначала лучшие</option><option value="duration">Ближе по времени</option><option value="distance">Ближе по расстоянию</option>
      </select>
    </label>
    <span className="result-count" role="status">Показано {shown} из {total}</span>
    <details className="result-filters"><summary>Фильтры</summary><div className="filter-list">
      <label><input type="checkbox" checked={options.requireForecast} onChange={(event) => onChange({ ...options, requireForecast: event.target.checked })}/> Есть прогноз</label>
      <label><input type="checkbox" checked={options.requireLiveRoute} onChange={(event) => onChange({ ...options, requireLiveRoute: event.target.checked })}/> Маршрут рассчитан</label>
    </div></details>
  </div>;
}
