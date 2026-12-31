import { cookies } from "next/headers";
import Link from "next/link";
import { inviteCookie, inviteExpiry } from "@/lib/trip/invite";
import { moscowDay } from "@/lib/trip/plan";
import { Invitation, Wizard } from "./Wizard";
import { Sharing } from "./Sharing";
import styles from "./trip.module.css";

export const metadata = { title: "Поездка на день · Weekend Compass", robots: { index: false, follow: false } };

export default async function TripPage() {
  const invited = inviteExpiry((await cookies()).get(inviteCookie)?.value);
  const tomorrow = moscowDay(Date.parse(moscowDay()) + 86400000);
  return <main className={styles.page}>
    <header><Link className="brand" href="/"><span aria-hidden>↗</span> Weekend Compass</Link></header>
    <section className={styles.card}>
      {invited ? <Wizard tomorrow={tomorrow} pilot={process.env.PILOT_METRICS_ENABLED === "true" &&
        (process.env.PILOT_METRICS_SECRET?.length ?? 0) >= 32}/> : <Invitation/>}
      {!invited && <Sharing/>}
    </section>
  </main>;
}
