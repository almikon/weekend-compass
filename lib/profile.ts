import { z } from "zod";

export const profilePreferencesSchema = z.object({
  transport: z.enum(["car", "public_transport", "any"]),
  maxTravelMinutes: z.number().int().min(15).max(1440),
  maxDistanceKm: z.number().int().min(30).max(500),
  activities: z.array(z.enum(["nature", "city", "culture"])).min(1).max(3).transform((items) => [...new Set(items)]),
  minimumTemperature: z.number().int().min(-20).max(40),
  maximumRainProbability: z.number().int().min(0).max(100),
  maximumWindSpeed: z.number().int().min(0).max(100),
}).strict();

export type ProfilePreferences = z.infer<typeof profilePreferencesSchema>;

export const DEFAULT_PROFILE_PREFERENCES: ProfilePreferences = {
  transport: "any",
  maxTravelMinutes: 180,
  maxDistanceKm: 150,
  activities: ["nature"],
  minimumTemperature: 14,
  maximumRainProbability: 35,
  maximumWindSpeed: 35,
};
