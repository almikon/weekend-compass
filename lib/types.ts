export type Activity = "nature" | "city" | "culture";

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface SearchRequest {
  origin: Coordinates;
  originName?: string;
  radiusKm: number;
  dates: string[];
  activity: Activity;
  weatherPreferences: {
    minimumTemperature: number;
    maximumRainProbability: number;
    maximumWindSpeed: number;
  };
}

export interface DailyWeather {
  date: string;
  minTemperature: number;
  maxTemperature: number;
  rainProbability: number;
  precipitation: number;
  windSpeed: number;
  weatherCode: number;
  description: string;
}

export interface Attraction {
  name: string;
  kind: string;
  distanceKm?: number;
}

export interface Destination {
  id: string;
  name: string;
  country?: string;
  coordinates: Coordinates;
  distanceKm: number;
  estimatedDriveMinutes: number;
  score: number;
  weatherScore: number;
  attractionsScore: number;
  travelScore: number;
  summary: string;
  weather: DailyWeather[];
  attractions: Attraction[];
  source: "live" | "fallback";
}

export interface SearchResponse {
  destinations: Destination[];
  generatedAt: string;
  warnings: string[];
}
