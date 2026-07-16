import type { Destination } from "@/lib/types";
import { DestinationCard } from "./DestinationCard";

export function ResultsList({ destinations }: { destinations: Destination[] }) {
  if (!destinations.length) return <div className="filtered-empty" role="status"><h3>Нет вариантов с такими фильтрами</h3><p>Снимите один из фильтров — исходные результаты поиска сохранены.</p></div>;
  return <div className="cards">{destinations.map((destination, index) => <DestinationCard key={destination.id} destination={destination} index={index}/>)}</div>;
}
