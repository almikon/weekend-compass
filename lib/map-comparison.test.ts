import { describe, expect, it } from "vitest";
import type { Destination } from "./types";
import {
  buildOpenStreetMapRouteUrl,
  calculateMapBounds,
  limitMapDestinations,
  loadOptionalMap,
  selectedDestinationId,
} from "./map-comparison";

function destination(id: string, latitude = 55, longitude = 37): Destination {
  return { id, coordinates: { latitude, longitude } } as Destination;
}

describe("map comparison utilities", () => {
  it("builds a route link on a fixed trusted host with origin and destination", () => {
    const url = new URL(buildOpenStreetMapRouteUrl(
      { latitude: 55.75, longitude: 37.61 },
      { latitude: 56.12, longitude: 38.01 },
    ));
    expect(url.origin).toBe("https://www.openstreetmap.org");
    expect(url.pathname).toBe("/directions");
    expect(url.searchParams.get("route")).toBe("55.75,37.61;56.12,38.01");
  });

  it("limits markers to eight and excludes invalid coordinates", () => {
    const items = Array.from({ length: 10 }, (_, index) => destination(String(index), index, index));
    items.splice(2, 0, destination("invalid", 120, 0));
    expect(limitMapDestinations(items).map((item) => item.id)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7"]);
  });

  it("creates a useful envelope for one point", () => {
    expect(calculateMapBounds([{ latitude: 55, longitude: 37 }])).toEqual({
      southWest: [36.96, 54.96],
      northEast: [37.04, 55.04],
    });
  });

  it("covers several points and ignores invalid values", () => {
    expect(calculateMapBounds([
      { latitude: 55, longitude: 37 },
      { latitude: 56, longitude: 39 },
      { latitude: Number.NaN, longitude: 0 },
    ])).toEqual({ southWest: [37, 55], northEast: [39, 56] });
  });

  it("keeps selection by stable id and falls back to the first visible item", () => {
    const items = [destination("second"), destination("first")];
    expect(selectedDestinationId("first", items)).toBe("first");
    expect(selectedDestinationId("missing", items)).toBe("second");
    expect(selectedDestinationId("missing", [])).toBeNull();
  });

  it("degrades gracefully when the map chunk fails or WebGL is unsupported", async () => {
    await expect(loadOptionalMap(async () => { throw new Error("offline"); })).resolves.toEqual({ state: "error" });
    await expect(loadOptionalMap(async () => ({ isMapSupported: () => false }))).resolves.toEqual({ state: "unsupported" });
  });
});
