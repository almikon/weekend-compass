"use client";
import { useRouter } from "next/navigation";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AdvancedSecurity } from "./AdvancedSecurity";
import { DataPrivacy } from "./DataPrivacy";
import { LoginMethods } from "./LoginMethods";
import { ProfilePreferencesForm } from "./ProfilePreferencesForm";
import { SecurityCenter } from "./SecurityCenter";

type Summary = { account: { name: string; email: string; emailVerified: boolean; createdAt: string }; hasPassword: boolean; googleConfigured: boolean; passkeyEnabled: boolean; twoFactorAvailable: boolean; twoFactorEnabled: boolean };

export default function ProfilePage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const router = useRouter();
  useEffect(() => { fetch("/api/account/security", { cache: "no-store" }).then(async (response) => { if (response.status === 401) { router.replace("/auth?next=/profile"); return null; } if (!response.ok) throw new Error(); return response.json(); }).then(setSummary).catch(() => setSummary(null)); }, [router]);
  return <main className="profile-page"><Link href="/">← Вернуться к поиску</Link><h1>Аккаунт</h1>{summary && <header className="account-summary"><div><b>{summary.account.name}</b><span>{summary.account.email}</span></div><div><span>{summary.account.emailVerified ? "Почта подтверждена" : "Почта не подтверждена"}</span><span>С нами с {new Date(summary.account.createdAt).toLocaleDateString("ru-RU")}</span></div></header>}<nav className="account-nav" aria-label="Разделы аккаунта"><a href="#preferences">Настройки поездок</a><a href="#methods">Способы входа</a><a href="#security">Безопасность</a><a href="#advanced-security">Усиленная защита</a><a href="#data">Данные и приватность</a></nav><ProfilePreferencesForm/>{summary && <><section id="methods" className="account-section"><h2>Способы входа</h2><LoginMethods maskedEmail={summary.account.email} googleConfigured={summary.googleConfigured}/></section><SecurityCenter hasPassword={summary.hasPassword}/><AdvancedSecurity passkeyEnabled={summary.passkeyEnabled} twoFactorAvailable={summary.twoFactorAvailable} initialTwoFactorEnabled={summary.twoFactorEnabled} hasPassword={summary.hasPassword}/></>}<DataPrivacy/></main>;
}
