import type { Coordinates, Destination } from "@/lib/types";
import { DestinationCard } from "./DestinationCard";

export function ResultsList({ searchId, origin, destinations, selectedId, onSelect }: {
  searchId: string;
  origin?: Coordinates;
  destinations: Destination[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  if (!destinations.length) return <div className="filtered-empty" role="status"><h3>Нет вариантов с такими фильтрами</h3><p>Снимите один из фильтров — исходные результаты поиска сохранены.</p></div>;
  return <div className="cards">{destinations.map((destination, index) => <DestinationCard
    key={destination.id}
    searchId={searchId}
    origin={origin}
    destination={destination}
    index={index}
    selected={destination.id === selectedId}
    onSelect={onSelect}
  />)}</div>;
}
