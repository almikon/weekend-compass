"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { loadOptionalMap } from "@/lib/map-comparison";
import { displayDate, parseTime } from "@/lib/russian-date";
import { RussianDate } from "../components/RussianDate";
import categories from "../../catalog/categories.json";
import type { Plan, TripInput } from "@/lib/trip/plan";
import { paces } from "@/lib/trip/pace";
import { navigationLinks } from "@/lib/trip/navigation";
import type { Coordinates } from "@/lib/types";
import styles from "./trip.module.css";
import { Download } from "./Download";
import { Sharing } from "./Sharing";
import { usePilot } from "./usePilot";
import { Offline } from "./Offline";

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

function Pace({ plan }: { plan: Plan }) {
  return <p>{plan.pace.label} темп · остановок: {plan.stops.length}.
    {plan.shortened && ` Меньше обычных ${plan.pace.min}–${plan.pace.max}: для продолжения маршрута нет подходящих пеших остановок с учётом расписания и условий поездки.`}</p>;
}

function Budget({ plan }: { plan: Plan }) {
  const { balance, incomplete } = plan;
  return <>
    {plan.extraMinutes > 0 && <p>Превышение времени в пути туда: {plan.extraMinutes} мин</p>}
    {balance !== null && <p>{balance < 0 ? `Превышение бюджета: ${-balance} ₽` :
      `Остаток по учтённым расходам: ${balance} ₽`}</p>}
    {incomplete && <p>Смета неполная. Уточните: {[
      plan.incompleteTickets && "билеты", plan.parkingRubles === null && "парковка",
      plan.incompleteTolls && "платные дороги",
    ].filter(Boolean).join(", ")}. {balance !== null && balance >= 0 && "Итог может превысить бюджет."}</p>}
  </>;
}

function Rain({ plan, choose }: { plan: Plan; choose: (option: Plan) => void }) {
  const { backup, warnings, missingHours } = plan;
  return <>
    {missingHours && <p>Почасовой прогноз доступен не для всей прогулки.</p>}
    {warnings.length > 0 && <aside className={styles.rain}>
      <strong>Возможны осадки во время прогулки</strong>
      <ul>{warnings.map(w => <li key={w}>{w}</li>)}</ul>
      {backup ? <>
        <strong>Запасная программа · {backup.name}</strong>
        <p>{backup.stops.map(s => s.name).join(" → ")}. Посещения в помещении, до входа нужно дойти пешком.</p>
        <p>Туда {backup.out.durationMinutes} мин · дома в {backup.events.at(-1)?.[0]} · ≈ {backup.cost.subtotal} ₽
          {backup.incomplete && " (неполная смета)"}</p>
        <button className={styles.secondary} onClick={() => choose(backup)}>Открыть запасную программу: {backup.name}</button>
      </> : <p>Подходящей замены в помещении нет. Проверьте прогноз перед выездом.</p>}
    </aside>}
  </>;
}

function Navigate({ label, point, onUse }: { label: string; point: Coordinates; onUse: () => void }) {
  return <details className={styles.navigate}>
    <summary>{label}</summary>
    {Object.entries(navigationLinks(point)).map(([name, href]) =>
      <a key={name} href={href} onClick={onUse} target="_blank" rel="noopener noreferrer">{name} ↗</a>)}
  </details>;
}

function Program({ plan, origin, choose, onUse }: { plan: Plan; origin: Coordinates; choose: (option: Plan) => void; onUse: () => void }) {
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
    <Pace plan={plan}/>
    <p>{plan.weather || "Прогноз пока недоступен"} · {plan.out.durationMinutes} мин туда, {plan.back.durationMinutes} мин обратно без пробок</p>
    <Rain plan={plan} choose={choose}/>
    <ol className={styles.timeline}>{plan.events.map(([time, label]) =>
      <li key={`${time}-${label}`}><time>{time}</time><span>{label}</span></li>)}</ol>
    <p>{plan.notes}</p><p>{plan.accessibility} {plan.exertion}</p>
    <h2>Открыть в навигаторе</h2>
    <p>Выберите точку и карту. Передаём только координаты выбранного места.</p>
    <Navigate label="Общая парковка" point={plan.parking} onUse={onUse}/>
    {plan.stops.map((stop, i) => <div key={stop.id}>
      <Navigate label={`Вход ${i + 1} · ${stop.name}`} point={stop.entrance} onUse={onUse}/>
      <a href={stop.source} target="_blank" rel="noreferrer">{i + 1}. {stop.name} ↗</a>
      {stop.notes && <p>{stop.notes}</p>}
      {stop.missing > 0 && <p>Уточните стоимость входа для {stop.missing} чел.</p>}
    </div>)}
    {plan.children && <p>{plan.children}</p>}
    <h2>{plan.people === 1 ? "Расходы на одного" : `Расходы на всех · ${plan.people} чел.`}</h2>
    <dl className={styles.cost}>
      <dt>Билеты и экскурсии по известным тарифам</dt><dd>{cost.ticket === null ? "Уточнить" : `${cost.ticket} ₽`}</dd>
      <dt>Обед · {cost.lunch / plan.people} ₽ × {plan.people}</dt><dd>{cost.lunch} ₽</dd>
      <dt>Топливо на машину</dt><dd>≈ {cost.fuel} ₽</dd>
      <dt>Общая парковка</dt><dd>{plan.parkingRubles === null ? "Нет цены" : `${plan.parkingRubles} ₽`}</dd>
      <dt>Платные дороги</dt><dd>{plan.tollRubles === null ? "Нет цены" : `${plan.tollRubles} ₽`}</dd>
      <dt>Учтённые расходы</dt><dd>≈ {cost.subtotal} ₽</dd>
    </dl>
    <Budget plan={plan}/>
    <p>Топливо рассчитано на оба пути при 8 л/100 км и 65 ₽/л.</p>
    {failed ? <p role="status">Карта недоступна. Расписание и расходы можно посмотреть на этой странице.</p> :
      !map ? <p>Загружаем карту…</p> : <map.DestinationMap origin={origin} selectedId="parking" onError={onError} destinations={[
        ...plan.stops.map((stop, i) => ({ id: stop.id, name: `${i + 1}. ${stop.name}`, coordinates: stop.entrance, routingSource: plan.out.source })),
        { id: "parking", name: "Парковка", coordinates: plan.parking, routingSource: plan.out.source, routeGeometry: plan.out.geometry },
      ]}/>}
  </>;
}

const steps = ["when", "party", "interests", "limits", "results", "program"] as const;
type Step = typeof steps[number];
const defaults = { maxMinutes: 120, radiusKm: 200, lunchRubles: 800 };

export function Wizard({ tomorrow, pilot }: { tomorrow: string; pilot: boolean }) {
  const metrics = usePilot();
  const ready = useReady();
  const firstDay = new Date(tomorrow);
  firstDay.setUTCDate(firstDay.getUTCDate() + (6 - firstDay.getUTCDay()) % 7);
  const [step, setStep] = useState<Step>("when");
  const [quick, setQuick] = useState(false);
  const [adults, setAdults] = useState("1");
  const [ages, setAges] = useState("");
  const [older, setOlder] = useState(false);
  const [pet, setPet] = useState(false);
  const [input, setInput] = useState<TripInput>({
    date: firstDay.toISOString().slice(0, 10), origin: moscow, leave: "09:00", homeBy: "20:00", ...defaults,
  });
  const [groups, setGroups] = useState<{ label: string; plans: Plan[] }[]>([]);
  const [selected, setSelected] = useState<Plan>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [step]);
  function go(next: Step) { setMessage(""); setStep(next); }
  function choose(plan: Plan) {
    metrics.record("selected");
    setSelected(plan);
    go("program");
    if (step === "program") heading.current?.focus();
  }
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
    let request = input;
    if (step === "when") {
      if (!input.date) return setMessage("Введите существующую дату в формате ДД.ММ.ГГГГ.");
      if (input.date < tomorrow) return setMessage(`Выберите дату начиная с ${displayDate(tomorrow)}.`);
      const leave = parseTime(input.leave);
      const homeBy = parseTime(input.homeBy);
      if (!leave || !homeBy) return setMessage("Введите время от 00:00 до 23:59.");
      if (leave >= homeBy) return setMessage("Время возвращения должно быть позже выезда.");
      setInput({ ...input, leave, homeBy });
      const fast = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "quick";
      setQuick(fast);
      metrics.record("started");
      if (!fast) return go("party");
      request = { origin: input.origin, date: input.date, leave, homeBy, ...defaults };
    }
    if (step === "party") {
      const list = ages.trim() ? ages.split(",").map(age => age.trim()) : [];
      if (!/^[1-9]$/.test(adults) || list.length + Number(adults) > 9)
        return setMessage("Нужен хотя бы один взрослый. В одной машине — до 9 человек вместе с водителем.");
      if (list.some(age => !/^(?:\d|1[0-7])$/.test(age))) return setMessage("Укажите возраст каждого ребёнка от 0 до 17 лет через запятую.");
      setInput({ ...input, party: { adults: Number(adults), ages: list.map(Number), older, pet } });
      return go("interests");
    }
    if (step === "interests") {
      if ((event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "any") setInput({ ...input, interests: [] });
      return go("limits");
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await post("/api/trip", request);
      if (response.status === 403) return window.location.reload();
      if (response.status === 400) return setMessage("Проверьте дату, ограничения и точку выезда в Москве.");
      if (response.status === 429) return setMessage("Слишком много запросов. Попробуйте через минуту.");
      if (!response.ok) throw new Error();
      const result = await response.json();
      metrics.record("completed");
      setGroups([
        { label: "По вашим условиям", plans: result.plans },
        { label: "Бюджет нужно уточнить", plans: result.unverified },
        { label: "Превышение до 15% по известным данным", plans: result.alternatives },
      ].filter(group => group.plans.length));
      if (result.unavailable) setMessage("Не удалось проверить часть маршрутов. Повторите поиск позже.");
      setStep("results");
    } catch { setMessage("Каталог или сервис поездок недоступен. Попробуйте ещё раз."); }
    finally { setBusy(false); }
  }
  const title = { when: "Когда выезжаем?", party: "Кто едет?", interests: "Что интересно?", limits: "Условия поездки", results: "Куда поедем?", program: selected?.name }[step];
  const path: readonly Step[] = quick && step !== "when" ? ["when", "results", "program"] : steps;
  const index = path.indexOf(step);
  const party = quick ? undefined : input.party;
  const interests = quick ? [] : input.interests ?? [];
  return <>
    <div className="eyebrow">На машине · шаг {index + 1} из {path.length}</div>
    <progress max={path.length} value={index + 1} aria-label="Планирование поездки"/>
    <h1 ref={heading} tabIndex={-1}>{title}</h1>
    {step !== "when" && <p>{displayDate(input.date)} · {input.leave}–{input.homeBy} мск</p>}
    {step !== "when" && step !== "party" && <p>{party ? `Взрослых: ${party.adults} · детей: ${party.ages.length}${party.older ? " · со старшими" : ""}${party.pet ? " · с питомцем" : ""}` : "Один взрослый"}</p>}
    {message && <p role="alert">{message}</p>}
    {step !== "results" && step !== "program" && <form onSubmit={submit}>
      <fieldset key={step} disabled={!ready || busy}>
        {step === "when" ? <>
          <p>Старт и возвращение: <strong>{input.origin === moscow ? "Москва, Тверской бульвар" : "моя геопозиция"}</strong>.</p>
          <p>Для расчёта дороги координаты передаются маршрутизатору. Точку не сохраняем в профиле.</p>
          {input.origin === moscow ? <button type="button" className={styles.secondary} onClick={locate}>Использовать геопозицию</button> :
            <button type="button" className={styles.secondary} onClick={() => setInput({ ...input, origin: moscow })}>Выехать из центра Москвы</button>}
          <RussianDate label="Дата поездки" min={tomorrow} value={input.date} onChange={date => setInput({ ...input, date })}/>
          <p>Время московское, 24-часовой формат.</p>
          <div className={styles.pair}>
            {(["leave", "homeBy"] as const).map(field => <label key={field}>{field === "leave" ? "Выезд" : "Дома до"}
              <input inputMode="numeric" placeholder="ЧЧ:ММ" value={input[field]} maxLength={5}
                onChange={e => setInput({ ...input, [field]: e.target.value })}
                onBlur={() => setInput(prev => ({ ...prev, [field]: parseTime(prev[field]) || prev[field] }))}/>
            </label>)}
          </div>
          <p>Для одного: до 120 минут в пути, радиус 200 км, 800 ₽ на обед.</p>
          <button className={styles.primary} value="quick">{busy ? "Подождите…" : "Найти для одного"}</button>
          <button className={styles.secondary} value="details">Настроить поездку</button>
        </> : step === "party" ? <>
          <label>Взрослые<input inputMode="numeric" value={adults} onChange={e => setAdults(e.target.value)}/></label>
          <label>Возраст детей через запятую<input placeholder="Например, 3, 8" value={ages} onChange={e => setAges(e.target.value)}/></label>
          <p>Если детей нет, оставьте поле пустым. До 9 человек вместе с водителем.</p>
          <label className={styles.check}><input type="checkbox" checked={older} onChange={e => setOlder(e.target.checked)}/>Со старшими родственниками</label>
          <p>Включите их в число взрослых. Покажем места с описанием доступности и нагрузки.</p>
          <label className={styles.check}><input type="checkbox" checked={pet} onChange={e => setPet(e.target.checked)}/>С питомцем</label>
          <button className={styles.primary}>Далее</button>
        </> : step === "interests" ? <>
          <p>Можно выбрать несколько. Сначала покажем места с наибольшим числом совпадений. «С детьми» не меняет состав компании.</p>
          {categories.map(({ id, name }) => <label key={id} className={styles.check}>
            <input type="checkbox" checked={interests.includes(id)} onChange={e => setInput({ ...input,
              interests: e.target.checked ? [...interests, id] : interests.filter(key => key !== id),
            })}/>{name}
          </label>)}
          <button className={styles.primary}>Далее</button>
          <button className={styles.secondary} value="any">Не важно</button>
        </> : <>
          <p>Интересы: {categories.filter(c => interests.includes(c.id)).map(c => c.name).join(", ") || "любые"}</p>
          <fieldset>
            <legend>Темп поездки · ориентир по числу остановок</legend>
            {Object.entries(paces).map(([key, pace]) => <label key={key} className={styles.check}>
              <input type="radio" name="pace" checked={(input.pace ?? "moderate") === key}
                onChange={() => setInput({ ...input, pace: key as TripInput["pace"] })}/>
              {pace.label} · {pace.min}–{pace.max}
            </label>)}
          </fieldset>
          <label className={styles.check}><input type="checkbox" checked={!!input.preferIndoors}
            onChange={e => setInput({ ...input, preferIndoors: e.target.checked })}/>В дождь предпочитаю помещения</label>
          <label>В пути туда, до (мин)<input type="number" required min="1" max="360" defaultValue={input.maxMinutes} onChange={e => setInput({ ...input, maxMinutes: e.target.valueAsNumber })}/></label>
          <label>Радиус поиска (км)<input type="number" required min="1" max="300" defaultValue={input.radiusKm} onChange={e => setInput({ ...input, radiusKm: e.target.valueAsNumber })}/></label>
          <label>На обед с человека (₽)<input type="number" required min="0" max="50000" defaultValue={input.lunchRubles} onChange={e => setInput({ ...input, lunchRubles: e.target.valueAsNumber })}/></label>
          <label>Бюджет всей компании (₽)<input type="number" inputMode="numeric" min="1" max={Number.MAX_SAFE_INTEGER} placeholder="Без ограничения" defaultValue={input.budgetRubles}
            onChange={e => setInput({ ...input, budgetRubles: e.target.value ? e.target.valueAsNumber : undefined })}/></label>
          <p>На обед оставим час. Между остановками учтём пеший переход и 15 минут в запасе. Дорогу обратно считаем отдельно.</p>
          <button className={styles.primary}>{busy ? "Подождите…" : "Найти поездки"}</button>
        </>}
      </fieldset>
    </form>}
    {step === "results" && <>
      {!groups.length && !message && <p role="status">Нет подходящих направлений. Проверьте состав компании, дату, радиус, время и бюджет поездки.</p>}
      {groups.length > 0 && <p>{!quick && input.preferIndoors
        ? "Сначала варианты без предупреждений об осадках, затем совпадения по интересам."
        : "Сначала совпадения по интересам, затем варианты без предупреждений об осадках."} Далее сравниваем дорогу туда, полноту сметы и расходы.</p>}
      {!quick && <p>В пути туда до {input.maxMinutes} мин · {input.budgetRubles ? `бюджет ${input.budgetRubles} ₽` : "без ограничения бюджета"}</p>}
      {groups.map(group => <section key={group.label}>
        <h2>{group.label}</h2>
        {group.plans.map(plan => <article key={plan.id} className={styles.option}>
        <h3>{plan.name}</h3>
        <Pace plan={plan}/>
        {plan.stops.map((stop, i) => <p key={stop.id}>{i + 1}. {stop.name}{stop.matches.length ? ` · ${stop.matches.join(", ")}` : ""}</p>)}
        {interests.length > 0 && <p>{plan.matches.length ? `По вашим интересам: ${plan.matches.join(", ")}` : "Другой вариант · без совпадений по интересам"}</p>}
        <p>{plan.out.durationMinutes} мин в пути · дома в {plan.events.at(-1)?.[0]}</p>
        <p>{plan.weather || "Прогноз пока недоступен"}</p>
        <Rain plan={plan} choose={choose}/>
        <p>Учтённые расходы ≈ {plan.cost.subtotal} ₽</p>
        <Budget plan={plan}/>
        <button className={styles.primary} onClick={() => choose(plan)}>Выбрать: {plan.name}</button>
        </article>)}
      </section>)}
    </>}
    {step === "program" && selected && <>
      <Download plan={selected} date={input.date} onUse={() => metrics.record("used")}/>
      {selected.draft && <Sharing draft={selected.draft}/>}
      <Offline key={`offline-${selected.stops.map(s => s.id).join(",")}`} plan={selected} date={input.date} onUse={() => metrics.record("used")}/>
      <Program key={selected.stops.map(s => s.id).join(",")} plan={selected} origin={input.origin} choose={choose} onUse={() => metrics.record("used")}/>
    </>}
    {step === "results" && !quick && <button className={styles.secondary} onClick={() => go("when")}>Изменить настройки</button>}
    {index > 0 && <button className={styles.secondary} disabled={busy} onClick={() => go(path[index - 1])}>← Назад</button>}
    {step === "when" && <Sharing/>}
    {pilot && <details>
      <summary>Добровольная аналитика пилота</summary>
      <p>На 35 дней сохраним отметки о старте, выдаче, выборе и использовании программы под псевдонимом приглашения. Адреса и маршруты не записываем. Отказ не ограничивает поиск.</p>
      <label className={styles.check}><input type="checkbox" checked={metrics.enabled}
        onChange={e => metrics.consent(e.target.checked)}/>Разрешаю на время этой страницы</label>
      <button className={styles.secondary} onClick={() => metrics.consent(false)}>Отозвать согласие и удалить события</button>
      <p role="status">{metrics.notice}</p>
    </details>}
  </>;
}
