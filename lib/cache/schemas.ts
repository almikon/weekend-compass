import { z } from "zod";

const coordinates = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) });
export const geocodingResultsSchema = z.array(coordinates.extend({ id: z.string(), name: z.string(), country: z.string(), admin1: z.string() }));
export const candidatesSchema = z.array(coordinates.extend({ id: z.string(), name: z.string(), country: z.string().optional(), distanceKm: z.number(), source: z.enum(["live", "fallback"]) }));
const day = z.object({ date: z.string(), minTemperature: z.number().nullable(), maxTemperature: z.number().nullable(), rainProbability: z.number().nullable(), precipitation: z.number().nullable(), windSpeed: z.number().nullable(), cloudCover: z.number().nullable(), weatherCode: z.number().nullable(), description: z.string() });
const hour = z.object({ localTime: z.string(), temperature: z.number().nullable(), rainProbability: z.number().nullable(), precipitation: z.number().nullable(), windSpeed: z.number().nullable(), cloudCover: z.number().nullable(), weatherCode: z.number().nullable() });
export const forecastSchema = z.object({ timezone: z.string(), utcOffsetSeconds: z.number(), status: z.enum(["available", "partial", "unavailable"]), days: z.array(day), hours: z.array(hour), unavailableDates: z.array(z.string()) });
export const routeSchema = z.object({ distanceKm: z.number().positive(), durationMinutes: z.number().positive(), tollRubles: z.int().nonnegative().optional(), source: z.enum(["estimate", "routing-provider"]), geometry: z.array(coordinates).optional() });
export const attractionResultSchema = z.object({ items: z.array(z.object({ name: z.string(), category: z.enum(["nature", "city", "culture"]), distanceKm: z.number().optional(), source: z.enum(["opentripmap", "openstreetmap", "fallback"]), quality: z.number().min(0).max(100).optional() })), status: z.enum(["live", "partial", "fallback"]) });
