import type {
  Attraction,
  Coordinates,
  DestinationCandidate,
  GeocodingResult,
  NormalizedForecast,
  RouteEstimate,
} from "./types";

export interface GeocodingProvider {
  search(query: string): Promise<GeocodingResult[]>;
}

export interface CandidateProvider {
  find(origin: Coordinates, radiusKm: number): Promise<DestinationCandidate[]>;
}

export interface WeatherProvider {
  getForecast(coordinates: Coordinates, requestedDates: string[]): Promise<NormalizedForecast>;
}

export interface PlacesProvider {
  findAttractions(candidate: DestinationCandidate): Promise<Attraction[]>;
}

export interface RoutingProvider {
  estimate(origin: Coordinates, candidate: DestinationCandidate): Promise<RouteEstimate>;
}

export interface RecommendationProviders {
  candidates: CandidateProvider;
  weather: WeatherProvider;
  places: PlacesProvider;
  routing: RoutingProvider;
}
