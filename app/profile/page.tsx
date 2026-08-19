"use client";

import { useEffect, useState } from "react";
import { DEFAULT_PROFILE_PREFERENCES, type ProfilePreferences } from "@/lib/profile";
import Link from "next/link";

export default function ProfilePage() {
  const [values, setValues] = useState<ProfilePreferences>(DEFAULT_PROFILE_PREFERENCES);
  const [status, setStatus] = useState("Загрузка…");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    fetch("/api/profile", { cache: "no-store" }).then(async (response) => {
      if (response.status === 401) { window.location.assign("/auth?next=/profile"); return null; }
      if (!response.ok) throw new Error();
      return response.json();
    }).then((data) => { if (data) { setValues(data.preferences); setStatus(""); } }).catch(() => setStatus("Не удалось загрузить профиль."));
  }, []);

  function update<K extends keyof ProfilePreferences>(key: K, value: ProfilePreferences[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setStatus("Сохраняем…");
    const response = await fetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
    setStatus(response.ok ? "Настройки сохранены." : "Не удалось сохранить настройки.");
  }

  async function removeAccount() {
    setStatus("Удаляем аккаунт…");
    const response = await fetch("/api/profile", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmation }) });
    if (response.ok) window.location.assign("/");
    else setStatus((await response.json().catch(() => null))?.error ?? "Не удалось удалить аккаунт.");
  }

  const activities: Array<[ProfilePreferences["activities"][number], string]> = [["nature", "Природа"], ["city", "Город"], ["culture", "Культура"]];
  return <main className="profile-page">
    <Link href="/">← Вернуться к поиску</Link>
    <h1>Профиль поездок</h1>
    <p>Храним email аккаунта, идентификатор способа входа и эти настройки. Каждый поиск можно изменить отдельно.</p>
    <form className="profile-card" onSubmit={save}>
      <label>Транспорт<select value={values.transport} onChange={(event) => update("transport", event.target.value as ProfilePreferences["transport"])}><option value="any">Любой</option><option value="car">Автомобиль</option><option value="public_transport">Общественный транспорт</option></select></label>
      <label>Максимальное время в пути, минут<input type="number" min="15" max="1440" value={values.maxTravelMinutes} onChange={(event) => update("maxTravelMinutes", Number(event.target.value))}/></label>
      <label>Максимальное расстояние, км<input type="number" min="30" max="500" value={values.maxDistanceKm} onChange={(event) => update("maxDistanceKm", Number(event.target.value))}/></label>
      <fieldset><legend>Типы отдыха</legend>{activities.map(([value, label]) => <label key={value}><input type="checkbox" checked={values.activities.includes(value)} onChange={(event) => update("activities", event.target.checked ? [...values.activities, value] : values.activities.filter((item) => item !== value))}/>{label}</label>)}</fieldset>
      <label>Минимальная температура, °C<input type="number" min="-20" max="40" value={values.minimumTemperature} onChange={(event) => update("minimumTemperature", Number(event.target.value))}/></label>
      <label>Максимальный риск дождя, %<input type="number" min="0" max="100" value={values.maximumRainProbability} onChange={(event) => update("maximumRainProbability", Number(event.target.value))}/></label>
      <label>Максимальный ветер, км/ч<input type="number" min="0" max="100" value={values.maximumWindSpeed} onChange={(event) => update("maximumWindSpeed", Number(event.target.value))}/></label>
      <button className="submit" type="submit">Сохранить настройки</button>
    </form>
    <section className="profile-card privacy-actions"><h2>Ваши данные</h2><a className="export-link" href="/api/profile/export" download>Скачать JSON-экспорт</a><h3>Удалить аккаунт</h3><p>Настройки, identity и все сессии будут удалены. История поиска станет анонимной до истечения общего срока хранения.</p><label>Для подтверждения введите УДАЛИТЬ<input value={confirmation} onChange={(event) => setConfirmation(event.target.value)}/></label><button className="danger-button" type="button" disabled={confirmation !== "УДАЛИТЬ"} onClick={removeAccount}>Удалить аккаунт</button></section>
    <p role="status" aria-live="polite">{status}</p>
  </main>;
}
