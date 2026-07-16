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
  { name: "Vladimir", country: "Russia", latitude: 56.129, longitude: 40.4066 },
  { name: "Tver", country: "Russia", latitude: 56.8587, longitude: 35.9176 },
  { name: "Yaroslavl", country: "Russia", latitude: 57.6261, longitude: 39.8845 },
  { name: "Ryazan", country: "Russia", latitude: 54.6296, longitude: 39.7419 },
  { name: "Suzdal", country: "Russia", latitude: 56.4195, longitude: 40.4495 },
  { name: "Paris", country: "France", latitude: 48.8566, longitude: 2.3522 },
  { name: "Rouen", country: "France", latitude: 49.4432, longitude: 1.0993 },
  { name: "Reims", country: "France", latitude: 49.2583, longitude: 4.0317 },
  { name: "Orléans", country: "France", latitude: 47.903, longitude: 1.9093 },
  { name: "Berlin", country: "Germany", latitude: 52.52, longitude: 13.405 },
  { name: "Potsdam", country: "Germany", latitude: 52.3906, longitude: 13.0645 },
  { name: "Leipzig", country: "Germany", latitude: 51.3397, longitude: 12.3731 },
  { name: "Dresden", country: "Germany", latitude: 51.0504, longitude: 13.7373 },
  { name: "Madrid", country: "Spain", latitude: 40.4168, longitude: -3.7038 },
  { name: "Toledo", country: "Spain", latitude: 39.8628, longitude: -4.0273 },
  { name: "Segovia", country: "Spain", latitude: 40.9429, longitude: -4.1088 },
  { name: "Barcelona", country: "Spain", latitude: 41.3874, longitude: 2.1686 },
  { name: "Girona", country: "Spain", latitude: 41.9794, longitude: 2.8214 },
  { name: "Tarragona", country: "Spain", latitude: 41.1189, longitude: 1.2445 },
  { name: "Rome", country: "Italy", latitude: 41.9028, longitude: 12.4964 },
  { name: "Viterbo", country: "Italy", latitude: 42.4207, longitude: 12.1077 },
  { name: "Amsterdam", country: "Netherlands", latitude: 52.3676, longitude: 4.9041 },
  { name: "Utrecht", country: "Netherlands", latitude: 52.0907, longitude: 5.1214 },
  { name: "Rotterdam", country: "Netherlands", latitude: 51.9244, longitude: 4.4777 },
  { name: "New York", country: "United States", latitude: 40.7128, longitude: -74.006 },
  { name: "Philadelphia", country: "United States", latitude: 39.9526, longitude: -75.1652 },
  { name: "Princeton", country: "United States", latitude: 40.3573, longitude: -74.6672 },
  { name: "San Francisco", country: "United States", latitude: 37.7749, longitude: -122.4194 },
  { name: "Sacramento", country: "United States", latitude: 38.5816, longitude: -121.4944 },
  { name: "Monterey", country: "United States", latitude: 36.6002, longitude: -121.8947 },
  { name: "Tokyo", country: "Japan", latitude: 35.6762, longitude: 139.6503 },
  { name: "Yokohama", country: "Japan", latitude: 35.4437, longitude: 139.638 },
  { name: "Nikkō", country: "Japan", latitude: 36.7199, longitude: 139.6982 },
];

export function fallbackCandidateCatalog(origin: Coordinates) {
  return knownDestinations.map((item) => ({ ...item, distanceKm: haversineKm(origin, item) }));
}

export function fallbackCandidates(origin: Coordinates, radiusKm: number) {
  return fallbackCandidateCatalog(origin)
    .filter((item) => item.distanceKm >= 20 && item.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 24);
}

export function fallbackAttractions(city: string): Attraction[] {
  return [
    { name: `Исторический центр — ${city}`, kind: "architecture", source: "fallback" },
    { name: `Главный городской музей`, kind: "museum", source: "fallback" },
    { name: `Парк и прогулочный маршрут`, kind: "nature", source: "fallback" },
  ];
}
