import { describe, expect, it, vi } from "vitest";
import { ProviderError } from "./errors";
import {
  adaptGeocodingResponse,
  adaptOpenTripMapResponse,
  adaptOsrmRouteResponse,
  adaptOverpassPlacesResponse,
  adaptOverpassResponse,
  adaptWeatherResponse,
  createPlacesProvider,
  createOsrmRoutingProvider,
} from "./providers";
import type { HttpClient } from "./http";

describe("Open-Meteo geocoding adapter", () => {
  it("normalizes optional fields", () => {
    expect(
      adaptGeocodingResponse({
        results: [{ id: 1, name: "Москва", latitude: 55.75, longitude: 37.62 }],
      }),
    ).toEqual([
      {
        id: "1",
        name: "Москва",
        country: "",
        admin1: "",
        latitude: 55.75,
        longitude: 37.62,
      },
    ]);
  });

  it("rejects invalid coordinates", () => {
    expect(() =>
      adaptGeocodingResponse({ results: [{ name: "Ошибка", latitude: 150, longitude: 37 }] }),
    ).toThrow(ProviderError);
  });
});

describe("OSRM routing adapter", () => {
  it("normalizes metres and seconds", () => {
    expect(
      adaptOsrmRouteResponse({ code: "Ok", routes: [{
        distance: 121340,
        duration: 7820,
        geometry: { type: "LineString", coordinates: [[37.61, 55.75], [38.77, 55.07]] },
      }] }),
    ).toEqual({
      distanceKm: 121.3,
      durationMinutes: 130,
      source: "routing-provider",
      geometry: [{ latitude: 55.75, longitude: 37.61 }, { latitude: 55.07, longitude: 38.77 }],
    });
  });

  it("rejects missing routes and malformed values", () => {
    expect(() => adaptOsrmRouteResponse({ code: "NoRoute", routes: [] })).toThrow(ProviderError);
    expect(() =>
      adaptOsrmRouteResponse({ code: "Ok", routes: [{ distance: -1, duration: 50 }] }),
    ).toThrow(ProviderError);
  });

  it("sends coordinates in OSRM longitude-latitude order", async () => {
    const client: HttpClient = {
      requestJson: vi.fn().mockResolvedValue({
        code: "Ok",
        routes: [{ distance: 121340, duration: 7820 }],
      }),
    };
    const provider = createOsrmRoutingProvider(client);

    await provider.estimate(
      { latitude: 55.7558, longitude: 37.6173 },
      {
        id: "kolomna",
        name: "Коломна",
        latitude: 55.0794,
        longitude: 38.7783,
        distanceKm: 115,
        source: "live",
      },
    );

    expect(client.requestJson).toHaveBeenCalledWith(
      expect.objectContaining({
        url: expect.stringContaining("/37.6173,55.7558;38.7783,55.0794?"),
        provider: "osrm",
        cache: "no-store",
        revalidateSeconds: undefined,
        timeoutMs: 6000,
      }),
    );
    const calledUrl = (client.requestJson as ReturnType<typeof vi.fn>).mock.calls[0][0].url as string;
    expect(calledUrl).toContain("overview=simplified");
    expect(calledUrl).toContain("geometries=geojson");
  });
});

describe("Overpass adapter", () => {
  it("keeps provider DTO details inside the adapter", () => {
    const candidates = adaptOverpassResponse(
      {
        elements: [
          {
            id: 42,
            lat: 55.0794,
            lon: 38.7783,
            tags: { name: "Kolomna", "name:ru": "Коломна", place: "city", population: "140000" },
          },
        ],
      },
    );

    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      id: "42",
      name: "Коломна",
      source: "live",
      placeType: "city",
      population: 140000,
    });
    expect(candidates[0]).not.toHaveProperty("tags");
  });
});

describe("Open-Meteo forecast adapter", () => {
  const response = {
    timezone: "Europe/Moscow",
    utc_offset_seconds: 10800,
    daily: {
      time: ["2026-07-18"],
      weather_code: [1],
      temperature_2m_max: [24.2],
      temperature_2m_min: [15.7],
      precipitation_sum: [0.2],
      precipitation_probability_max: [10],
      wind_speed_10m_max: [8.4],
      cloud_cover_mean: [20],
    },
    hourly: {
      time: ["2026-07-18T09:00"],
      temperature_2m: [18.5],
      precipitation: [0],
      precipitation_probability: [5],
      wind_speed_10m: [6.2],
      cloud_cover: [15],
      weather_code: [1],
    },
  };

  it("normalizes arrays and preserves timezone", () => {
    expect(adaptWeatherResponse(response, ["2026-07-18"])).toEqual({
      timezone: "Europe/Moscow",
      utcOffsetSeconds: 10800,
      status: "available",
      unavailableDates: [],
      days: [
        {
          date: "2026-07-18",
          weatherCode: 1,
          description: "Преимущественно ясно",
          maxTemperature: 24,
          minTemperature: 16,
          precipitation: 0.2,
          rainProbability: 10,
          windSpeed: 8,
          cloudCover: 20,
        },
      ],
      hours: [
        {
          localTime: "2026-07-18T09:00",
          temperature: 18.5,
          precipitation: 0,
          rainProbability: 5,
          windSpeed: 6.2,
          cloudCover: 15,
          weatherCode: 1,
        },
      ],
    });
  });

  it("rejects arrays with inconsistent lengths", () => {
    expect(() =>
      adaptWeatherResponse(
        { ...response, daily: { ...response.daily, weather_code: [] } },
        ["2026-07-18"],
      ),
    ).toThrow(ProviderError);
  });

  it("preserves missing values and reports unavailable dates", () => {
    const partial = {
      ...response,
      daily: {
        ...response.daily,
        temperature_2m_min: [null],
        precipitation_sum: [null],
      },
    };

    const result = adaptWeatherResponse(partial, ["2026-07-18", "2026-07-19"]);

    expect(result.status).toBe("partial");
    expect(result.days[0].minTemperature).toBeNull();
    expect(result.days[0].precipitation).toBeNull();
    expect(result.unavailableDates).toEqual(["2026-07-19"]);
  });
});

describe("OpenTripMap adapter", () => {
  it("keeps provider details in a neutral DTO for domain normalization", () => {
    expect(
      adaptOpenTripMapResponse([
        { name: "", kinds: "museum" },
        { name: "Кремль", kinds: "architecture,interesting_places", dist: 1250 },
      ]),
    ).toEqual([
      { name: "", kinds: ["museum"], distanceKm: undefined, quality: 55 },
      { name: "Кремль", kinds: ["architecture", "interesting_places"], distanceKm: 1.25, quality: 55 },
    ]);
  });

  it("leaves provider failures for the Attractions Service", async () => {
    process.env.OPENTRIPMAP_API_KEY = "test-secret";
    const failingClient: HttpClient = {
      requestJson: vi.fn().mockRejectedValue(
        new ProviderError("PROVIDER_UNAVAILABLE", "OpenTripMap unavailable", "opentripmap"),
      ),
    };

    await expect(createPlacesProvider(failingClient).findAttractions({
        id: "kolomna",
        name: "Коломна",
        latitude: 55.0794,
        longitude: 38.7783,
        distanceKm: 115,
        source: "live",
      })).rejects.toBeInstanceOf(ProviderError);
    delete process.env.OPENTRIPMAP_API_KEY;
  });
});

describe("OpenStreetMap places adapter", () => {
  it("normalizes named nodes and way centers as real attractions", () => {
    const places = adaptOverpassPlacesResponse({
      elements: [
        { id: 1, lat: 55.08, lon: 38.78, tags: { name: "Local museum", tourism: "museum" } },
        { id: 2, center: { lat: 55.09, lon: 38.79 }, tags: { name: "Central park", leisure: "park" } },
        { id: 3, lat: 55.1, lon: 38.8, tags: { tourism: "attraction" } },
        { id: 4, lat: 55.11, lon: 38.81, tags: { name: "Memorial plaque", historic: "memorial", memorial: "plaque" } },
      ],
    }, { latitude: 55.0794, longitude: 38.7783 });

    expect(places).toHaveLength(2);
    expect(places[0]).toMatchObject({
      name: "Local museum",
      kinds: expect.arrayContaining(["museum", "museums"]),
      source: "openstreetmap",
    });
    expect(places[1]).toMatchObject({
      name: "Central park",
      kinds: expect.arrayContaining(["park", "parks"]),
      source: "openstreetmap",
    });
    expect(places.every((place) => typeof place.distanceKm === "number")).toBe(true);
    expect(places[0].quality).toBeGreaterThan(places[1].quality ?? 0);
  });
});
