"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { loadOptionalMap } from "@/lib/map-comparison";
import type { Plan, TripInput } from "@/lib/trip/plan";
import type { Coordinates } from "@/lib/types";
import styles from "./trip.module.css";

const moscow = { latitude: 55.764, longitude: 37.605 };
const subscribe = () => () => {};
function useReady() {
  // A native submit before hydration would reload the page and lose the step.
  return useSyncExternalStore(subscribe, () => true, () => false);
}
const post = (url: string, body: unknown) => fetch(url, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  signal: AbortSignal.timeout(30000),
});

export function Invitation() {
  const ready = useReady();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("invite")).trim();
    setBusy(true);
    try {
      const response = await post("/api/trip/invite", code);
      if (response.ok) return window.location.reload();
      setMessage(response.status === 429 ? "Слишком много попыток. Попробуйте позже." : "Проверьте код и срок приглашения.");
    } catch { setMessage("Не удалось проверить код. Попробуйте ещё раз."); }
    setBusy(false);
  }
  return <form method="post" onSubmit={submit}>
    <div className="eyebrow">Закрытый пилот</div>
    <h1>Поездка на день</h1>
    <p>Введите личный код. Создавать аккаунт не нужно.</p>
    <label>Код приглашения<input name="invite" type="password" required autoComplete="off"/></label>
    {message && <p role="alert">{message}</p>}
    <button className={styles.primary} disabled={!ready || busy}>Продолжить</button>
  </form>;
}

function Program({ plan, origin }: { plan: Plan; origin: Coordinates }) {
  const [failed, setFailed] = useState(false);
  const [map, setMap] = useState<typeof import("../components/DestinationMap")>();
  const onError = useCallback(() => setFailed(true), []);
  useEffect(() => {
    let active = true;
    loadOptionalMap(() => import("../components/DestinationMap")).then(result => {
      if (!active) return;
      if (result.state === "ready") setMap(result.module);
      else setFailed(true);
    });
    return () => { active = false; };
  }, []);
  const { cost } = plan;
  return <>
    <p>{plan.weather || "Прогноз пока недоступен"} · {plan.out.durationMinutes} мин туда, {plan.back.durationMinutes} мин обратно без пробок</p>
    <ol className={styles.timeline}>{plan.events.map(([time, label]) =>
      <li key={time}><time>{time}</time><span>{label}</span></li>)}</ol>
    <p>{plan.notes}</p><p>{plan.accessibility} {plan.exertion}</p>
    <a href={plan.source} target="_blank" rel="noreferrer">Проверить условия посещения ↗</a>
    <h2>Смета на одного</h2>
    <dl className={styles.cost}>
      <dt>Вход</dt><dd>{cost.ticket === null ? "Уточнить" : `${cost.ticket} ₽`}</dd>
      <dt>Топливо</dt><dd>≈ {cost.fuel} ₽</dd>
      <dt>Обед</dt><dd>{cost.lunch} ₽</dd>
      <dt>Учтённые расходы</dt><dd>≈ {cost.subtotal} ₽</dd>
    </dl>
    <p>Смета неполная. Уточните {cost.ticket === null && "входной билет, "}стоимость парковки и платных дорог. Топливо рассчитано на оба пути при 8 л/100 км и 65 ₽/л.</p>
    {failed ? <p role="status">Карта недоступна. Расписание и смета сохранены на странице.</p> :
      !map ? <p>Загружаем карту…</p> : <map.DestinationMap origin={origin} selectedId="parking" onError={onError} destinations={[
        { id: "parking", name: "Парковка", coordinates: plan.parking, routingSource: plan.out.source, routeGeometry: plan.out.geometry },
        { id: "place", name: plan.place, coordinates: plan.entrance, routingSource: plan.out.source },
      ]}/>}
  </>;
}

export function Wizard({ tomorrow }: { tomorrow: string }) {
  const ready = useReady();
  const firstDay = new Date(tomorrow);
  firstDay.setUTCDate(firstDay.getUTCDate() + (6 - firstDay.getUTCDay()) % 7);
  const [step, setStep] = useState(1);
  const [input, setInput] = useState<TripInput>({
    date: firstDay.toISOString().slice(0, 10), origin: moscow, leave: "09:00", homeBy: "20:00", maxMinutes: 120, radiusKm: 200, lunchRubles: 800,
  });
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  function go(next: number) { setMessage(""); setStep(next); }
  function locate() {
    if (!navigator.geolocation) return setMessage("Геолокация недоступна. Можно выехать из центра Москвы.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({ coords: { latitude, longitude } }) => {
      setInput(prev => ({ ...prev, origin: { latitude, longitude } }));
      setBusy(false);
      setMessage("");
    }, () => {
      setMessage("Не удалось определить точку. Можно выехать из центра Москвы.");
      setBusy(false);
    }, { timeout: 10000 });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (input.leave >= input.homeBy) return setMessage("Время возвращения должно быть позже выезда.");
    if (step === 1) return go(2);
    setBusy(true);
    setMessage("");
    try {
      const response = await post("/api/trip", input);
      if (response.status === 403) return window.location.reload();
      if (response.status === 400) return setMessage("Проверьте дату, ограничения и точку выезда в Москве.");
      if (response.status === 429) return setMessage("Слишком много запросов. Попробуйте через минуту.");
      if (!response.ok) throw new Error();
      const result = await response.json();
      setPlans(result.plans);
      if (result.unavailable) setMessage("Не удалось проверить часть маршрутов. Повторите поиск позже.");
      setStep(3);
    } catch { setMessage("Каталог или сервис поездок недоступен. Попробуйте ещё раз."); }
    finally { setBusy(false); }
  }
  const title = ["", "Когда выезжаем?", "Условия поездки", "Куда поедем?", selected?.name][step];
  return <>
    <div className="eyebrow">На машине · один взрослый · шаг {step} из 4</div>
    <progress max={4} value={step} aria-label="Планирование поездки"/>
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    {step > 1 && <p>{input.date.split("-").reverse().join(".")} · {input.leave}–{input.homeBy} мск</p>}
    {message && step !== 4 && <p role="alert">{message}</p>}
    {step <= 2 && <form onSubmit={submit}>
      <fieldset disabled={!ready || busy}>
        {step === 1 ? <>
          <p>Старт и возвращение: <strong>{input.origin === moscow ? "Москва, Тверской бульвар" : "моя геопозиция"}</strong>.</p>
          <p>Для расчёта дороги координаты передаются маршрутизатору. Точку не сохраняем в профиле.</p>
          {input.origin === moscow ? <button type="button" className={styles.secondary} onClick={locate}>Использовать геопозицию</button> :
            <button type="button" className={styles.secondary} onClick={() => setInput({ ...input, origin: moscow })}>Выехать из центра Москвы</button>}
          <label>Дата поездки<input required type="date" min={tomorrow} value={input.date} onChange={e => setInput({ ...input, date: e.target.value })}/></label>
          <div className={styles.pair}>
            <label>Выезд<input type="time" required value={input.leave} onChange={e => setInput({ ...input, leave: e.target.value })}/></label>
            <label>Дома до<input type="time" required value={input.homeBy} onChange={e => setInput({ ...input, homeBy: e.target.value })}/></label>
          </div>
        </> : <>
          <label>В пути туда, до (мин)<input type="number" required min="1" max="360" defaultValue={input.maxMinutes} onChange={e => setInput({ ...input, maxMinutes: e.target.valueAsNumber })}/></label>
          <label>Радиус поиска (км)<input type="number" required min="1" max="300" defaultValue={input.radiusKm} onChange={e => setInput({ ...input, radiusKm: e.target.valueAsNumber })}/></label>
          <label>На обед (₽)<input type="number" required min="0" max="50000" defaultValue={input.lunchRubles} onChange={e => setInput({ ...input, lunchRubles: e.target.valueAsNumber })}/></label>
          <p>Отведём час на обед и по 15 минут на переходы. Дорогу обратно считаем отдельно.</p>
        </>}
        <button className={styles.primary}>{busy ? "Подождите…" : step === 1 ? "Далее" : "Найти поездки"}</button>
      </fieldset>
    </form>}
    {step === 3 && <>
      {!plans.length && !message && <p role="status">Нет подходящих направлений. Измените дату, радиус или время поездки.</p>}
      {plans.map(plan => <article key={plan.id} className={styles.option}>
        <h2>{plan.name}</h2>
        <p>{plan.place}</p>
        <p>{plan.out.durationMinutes} мин в пути · дома в {plan.events.at(-1)?.[0]}</p>
        <p>{plan.weather || "Прогноз пока недоступен"}</p>
        <p>Учтено ≈ {plan.cost.subtotal} ₽ · неполная смета{plan.cost.ticket === null && ", билет уточняется"}</p>
        <button className={styles.primary} onClick={() => { setSelected(plan); go(4); }}>Выбрать: {plan.name}</button>
      </article>)}
    </>}
    {step === 4 && selected && <Program plan={selected} origin={input.origin}/>}
    {step > 1 && <button className={styles.secondary} disabled={busy} onClick={() => {
      if (step === 4) setStep(3); else go(step - 1);
    }}>← Назад</button>}
  </>;
}
