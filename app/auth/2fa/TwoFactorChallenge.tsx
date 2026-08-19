"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/lib/auth-client";
import { AuthFlow } from "../AuthFlowPanel";

export function TwoFactorChallenge({ initialNext }: { initialNext: string }) {
  const [mode, setMode] = useState<"totp" | "recovery">("totp"); const [next, setNext] = useState(initialNext); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  useEffect(() => { const stored = sessionStorage.getItem("weekend-compass.auth-next"); if (stored?.startsWith("/") && !stored.startsWith("//")) queueMicrotask(() => setNext(stored)); }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) { event.preventDefault(); const data = new FormData(event.currentTarget); const code = String(data.get("code") || "").trim(); const trust = data.get("trust") === "on"; setBusy(true); setError(""); try { if (mode === "totp") await authClient.verifyTotp(code, trust); else await authClient.verifyBackupCode(code, trust); sessionStorage.removeItem("weekend-compass.auth-next"); window.location.assign(next); } catch { setError("Код не подошёл или попытки временно заблокированы."); setBusy(false); } }
  return <AuthFlow title="Двухфакторная проверка"><div className="auth-tabs" role="tablist" aria-label="Способ проверки"><button type="button" role="tab" aria-selected={mode === "totp"} onClick={() => setMode("totp")}>Код приложения</button><button type="button" role="tab" aria-selected={mode === "recovery"} onClick={() => setMode("recovery")}>Recovery code</button></div><form className="auth-form" aria-busy={busy} onSubmit={submit}><label>{mode === "totp" ? "Шестизначный код" : "Одноразовый recovery code"}<input name="code" inputMode={mode === "totp" ? "numeric" : "text"} autoComplete="one-time-code" pattern={mode === "totp" ? "[0-9]{6}" : undefined} required/></label>{mode === "totp" && <small>Код обновляется приложением каждые 30 секунд; решение принимает сервер.</small>}<label className="inline-check"><input name="trust" type="checkbox"/> Доверять этому устройству</label>{error && <p className="auth-alert" role="alert">{error}</p>}<button className="auth-submit" disabled={busy}>Проверить</button></form></AuthFlow>;
}
