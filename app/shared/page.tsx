import { Reader } from "./Reader";

export const metadata = { title: "Программа поездки", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default function SharedPage() {
  return <Reader/>;
}
