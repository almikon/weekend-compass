import type { Attraction, Coordinates } from "./types";
import { haversineKm } from "./geo";

const knownDestinations = [
  { name: "Oxford", country: "United Kingdom", latitude: 51.752, longitude: -1.2577 },
  { name: "Cambridge", country: "United Kingdom", latitude: 52.2053, longitude: 0.1218 },
  { name: "Brighton", country: "United Kingdom", latitude: 50.8225, longitude: -0.1372 },
  { name: "Canterbury", country: "United Kingdom", latitude: 51.2802, longitude: 1.0789 },
  { name: "Bath", country: "United Kingdom", latitude: 51.3811, longitude: -2.359 },
  { name: "Winchester", country: "United Kingdom", latitude: 51.0632, longitude: -1.308 },
  { name: "Rye", country: "United Kingdom", latitude: 50.9513, longitude: 0.7337 },
  { name: "Salisbury", country: "United Kingdom", latitude: 51.0688, longitude: -1.7945 },
  { name: "Moscow", country: "Russia", latitude: 55.7558, longitude: 37.6173 },
  { name: "Tula", country: "Russia", latitude: 54.193, longitude: 37.6178 },
  { name: "Kaluga", country: "Russia", latitude: 54.5138, longitude: 36.2612 },
  { name: "Kolomna", country: "Russia", latitude: 55.0794, longitude: 38.7783 },
  { name: "Zvenigorod", country: "Russia", latitude: 55.7297, longitude: 36.8553 },
  { name: "Sergiyev Posad", country: "Russia", latitude: 56.3103, longitude: 38.1353 },
  { name: "Pereslavl-Zalessky", country: "Russia", latitude: 56.7393, longitude: 38.8563 },
  { name: "Vladimir", country: "Russia", latitude: 56.129, longitude: 40.4066 }
];

export function fallbackCandidates(origin: Coordinates, radiusKm: number) {
  return knownDestinations
    .map((item) => ({ ...item, distanceKm: haversineKm(origin, item) }))
    .filter((item) => item.distanceKm >= 20 && item.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 24);
}

export function fallbackAttractions(city: string): Attraction[] {
  return [
    { name: `Исторический центр — ${city}`, kind: "architecture" },
    { name: `Главный городской музей`, kind: "museum" },
    { name: `Парк и прогулочный маршрут`, kind: "nature" },
  ];
}
