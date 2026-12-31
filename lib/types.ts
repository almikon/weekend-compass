export type Activity = "nature" | "city" | "culture";
export type Transport = "car" | "public_transport" | "any";
export type AttractionCategory = Activity;
export type AttractionsStatus = "live" | "partial" | "fallback";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface SearchRequest {
  searchId: string;
  anonymousSessionId: string;
  origin: Coordinates;
  originName?: string;
  radiusKm: number;
  maxTravelMinutes?: number;
  transport?: Transport;
  dates: string[];
  activity: Activity;
  weatherPreferences: {
    minimumTemperature: number;
    maximumRainProbability: number;
    maximumWindSpeed: number;
  };
}

export interface GeocodingResult extends Coordinates {
  id: string;
  name: string;
  country: string;
  admin1: string;
}

export interface DestinationCandidate extends Coordinates {
  id: string;
  name: string;
  country?: string;
  distanceKm: number;
  source: "live" | "fallback";
}

export interface DailyForecast {
  date: string;
  minTemperature: number | null;
  maxTemperature: number | null;
  rainProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  cloudCover: number | null;
  weatherCode: number | null;
  description: string;
}

export interface HourlyForecast {
  localTime: string;
  temperature: number | null;
  rainProbability: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  cloudCover: number | null;
  weatherCode: number | null;
}

export interface NormalizedForecast {
  timezone: string;
  utcOffsetSeconds: number;
  status: "available" | "partial" | "unavailable";
  days: DailyForecast[];
  hours: HourlyForecast[];
  unavailableDates: string[];
}

export interface Attraction {
  name: string;
  category: AttractionCategory;
  distanceKm?: number;
  source: "opentripmap" | "openstreetmap" | "fallback";
  quality?: number;
}

export interface AttractionResult {
  items: Attraction[];
  status: AttractionsStatus;
}

export interface RouteEstimate {
  tollRubles?: number;
  distanceKm: number;
  durationMinutes: number;
  source: "estimate" | "routing-provider";
  geometry?: Coordinates[];
}

export interface ScoreBreakdown {
  weather: number;
  attractions: number;
  travel: number;
  preference: number;
  weights: {
    weather: number;
    attractions: number;
    travel: number;
    preference: number;
  };
  weighted: {
    weather: number;
    attractions: number;
    travel: number;
    preference: number;
  };
  total: number;
}

export interface RecommendationExplanation {
  summary: string;
  reasons: string[];
  drawback: string;
}

export interface DestinationRecommendation {
  id: string;
  name: string;
  country?: string;
  coordinates: Coordinates;
  distanceKm: number;
  estimatedDriveMinutes: number;
  routingSource: RouteEstimate["source"];
  routeGeometry?: Coordinates[];
  score: number;
  weatherScore: number;
  attractionsScore: number;
  travelScore: number;
  preferenceScore: number;
  scoreBreakdown: ScoreBreakdown;
  summary: string;
  explanation: RecommendationExplanation;
  weather: DailyForecast[];
  attractions: Attraction[];
  attractionsStatus: AttractionsStatus;
  source: "live" | "fallback";
}

// Compatibility aliases for the current public API. They can be removed after
// consumers migrate to the domain names above.
export type DailyWeather = DailyForecast;
export type Destination = DestinationRecommendation;

export interface SearchResponse {
  searchId: string;
  destinations: DestinationRecommendation[];
  generatedAt: string;
  warnings: string[];
}
