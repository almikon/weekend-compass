import type {
  AttractionResult,
  Activity,
  Coordinates,
  DestinationCandidate,
  GeocodingResult,
  NormalizedForecast,
  RouteEstimate,
} from "./types";

export interface PlaceCandidate {
  name: string;
  kinds: string[];
  distanceKm?: number;
  source?: "opentripmap" | "openstreetmap";
  quality?: number;
}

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
  findAttractions(candidate: DestinationCandidate): Promise<PlaceCandidate[]>;
}

export interface AttractionsProvider {
  findAttractions(candidate: DestinationCandidate, activity: Activity): Promise<AttractionResult>;
}

export interface RoutingProvider {
  estimate(origin: Coordinates, candidate: DestinationCandidate): Promise<RouteEstimate>;
}

export interface RecommendationProviders {
  candidates: CandidateProvider;
  weather: WeatherProvider;
  attractions: AttractionsProvider;
  routing: RoutingProvider;
}
