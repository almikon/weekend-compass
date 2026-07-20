"use client";

import { useState } from "react";
import { trackClientEvent } from "@/lib/client-analytics";

const reasons = [
  ["relevant", "Подходящие варианты"],
  ["weather", "Погода"],
  ["distance", "Расстояние"],
  ["places", "Интересные места"],
  ["other", "Другое"],
] as const;

export function RecommendationFeedback({ searchId }: { searchId: string }) {
  const [value, setValue] = useState<"helpful" | "not_helpful" | null>(null);
  const [reason, setReason] = useState<(typeof reasons)[number][0] | "">("");
  const [submitted, setSubmitted] = useState(false);

  function submit() {
    if (!value || submitted) return;
    trackClientEvent({
      eventName: "recommendation_feedback_submitted",
      searchId,
      feedbackValue: value,
      ...(reason ? { feedbackReason: reason } : {}),
    });
    setSubmitted(true);
  }

  if (submitted) return <p className="feedback-thanks" role="status">Спасибо за отзыв.</p>;
  return <section className="feedback" aria-labelledby="feedback-title">
    <h3 id="feedback-title">Рекомендации были полезны?</h3>
    <div>
      <button type="button" aria-pressed={value === "helpful"} onClick={() => setValue("helpful")}>Да</button>
      <button type="button" aria-pressed={value === "not_helpful"} onClick={() => setValue("not_helpful")}>Нет</button>
    </div>
    {value && <label>Почему? <select value={reason} onChange={(event) => setReason(event.target.value as typeof reason)}>
      <option value="">Не указывать</option>
      {reasons.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select></label>}
    {value && <button type="button" className="feedback-submit" onClick={submit}>Отправить отзыв</button>}
  </section>;
}
