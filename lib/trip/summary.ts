import type { Plan } from "./plan";
import { displayDate } from "../russian-date";

// Export text only. Never serialize the plan, route geometry, request or browser session.
export function tripSummary(plan: Plan, date: string) {
  const rubles = (value: number | null) => value === null ? "цена неизвестна" : `${value} ₽`;
  const { cost, balance } = plan;
  return {
    title: plan.name,
    date: displayDate(date),
    sections: [
      { heading: "Расписание · время московское", lines: plan.events.map(([time, label]) => `${time}   ${label}`) },
      { heading: "Остановки", lines: plan.stops.map((s, i) =>
        `${i + 1}. ${s.name} · ${s.start}–${s.end}${s.missing ? " · уточните стоимость входа" : ""}`) },
      { heading: `Расходы · ${plan.people} чел.`, lines: [
        `Билеты и экскурсии: ${rubles(cost.ticket)}`, `Обед: ${rubles(cost.lunch)}`,
        `Топливо: ≈ ${rubles(cost.fuel)}`, `Парковка: ${rubles(plan.parkingRubles)}`,
        `Платные дороги: ${rubles(plan.tollRubles)}`, `Учтённые расходы: ≈ ${rubles(cost.subtotal)}`,
        ...(balance === null ? [] : [`${balance < 0 ? "Превышение" : "Остаток по известным расходам"}: ${rubles(Math.abs(balance))}`]),
        ...(plan.incomplete ? ["Смета неполная. Итог может быть выше."] : []),
      ] },
      { heading: "Перед выездом", lines: [
        `Без пробок: туда ${plan.out.durationMinutes} мин, обратно ${plan.back.durationMinutes} мин.`,
        ...(plan.extraMinutes ? [`Превышение времени в пути: ${plan.extraMinutes} мин.`] : []),
        plan.weather || "Прогноз недоступен.",
        ...(plan.missingHours ? ["Почасовой прогноз неполный."] : []),
        ...plan.warnings.map(w => `Возможны осадки: ${w}`),
        ...[plan.notes, plan.accessibility, plan.exertion, plan.children, ...plan.stops.map(s => s.notes)]
          .filter((s): s is string => !!s),
      ] },
    ],
  };
}
