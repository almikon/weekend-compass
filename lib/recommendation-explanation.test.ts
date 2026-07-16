import { describe, expect, it } from "vitest";
import { createRecommendationExplanation } from "./recommendation-explanation";

describe("recommendation explanation", () => {
  it("produces two reasons and one deterministic drawback separately from scoring", () => {
    const explanation = createRecommendationExplanation({
      distanceKm: 120,
      estimatedDriveMinutes: 135,
      weather: [{
        date: "2026-07-18", minTemperature: 15, maxTemperature: 23,
        rainProbability: 10, precipitation: 0, windSpeed: 8, cloudCover: 20,
        weatherCode: 1, description: "Ясно",
      }],
      attractions: [{ name: "Парк", category: "nature", source: "fallback" }],
      scoreBreakdown: {
        weather: 95, travel: 30, attractions: 70, preference: 90,
        weights: { weather: 0.45, travel: 0.25, attractions: 0.15, preference: 0.15 },
        weighted: { weather: 42.75, travel: 7.5, attractions: 10.5, preference: 13.5 }, total: 74,
      },
    });
    expect(explanation.reasons).toHaveLength(2);
    expect(explanation.reasons[0]).toContain("погода");
    expect(explanation.drawback).toContain("дорога");
    expect(explanation.summary).toContain("74/100");
  });
});
