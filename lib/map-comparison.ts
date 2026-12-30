import type { Coordinates, Destination } from "./types";

export const MAX_MAP_DESTINATIONS = 8;
export const DEFAULT_MAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";

export interface MapBounds {
  southWest: [longitude: number, latitude: number];
  northEast: [longitude: number, latitude: number];
}

export type OptionalMapLoadResult<T> =
  | { state: "ready"; module: T }
  | { state: "error" | "unsupported" };

export async function loadOptionalMap<T extends { isMapSupported: () => boolean }>(
  loader: () => Promise<T>,
): Promise<OptionalMapLoadResult<T>> {
  try {
    const loadedModule = await loader();
    return loadedModule.isMapSupported()
      ? { state: "ready", module: loadedModule }
      : { state: "unsupported" };
  } catch {
    return { state: "error" };
  }
}

function isValidCoordinate(point: Coordinates): boolean {
  return Number.isFinite(point.latitude)
    && Number.isFinite(point.longitude)
    && point.latitude >= -90
    && point.latitude <= 90
    && point.longitude >= -180
    && point.longitude <= 180;
}

export function limitMapDestinations<T extends Pick<Destination, "coordinates">>(destinations: T[]): T[] {
  return destinations.filter((item) => isValidCoordinate(item.coordinates)).slice(0, MAX_MAP_DESTINATIONS);
}

export function calculateMapBounds(points: Coordinates[]): MapBounds | null {
  const valid = points.filter(isValidCoordinate);
  if (!valid.length) return null;

  let minLatitude = valid[0].latitude;
  let maxLatitude = valid[0].latitude;
  let minLongitude = valid[0].longitude;
  let maxLongitude = valid[0].longitude;
  for (const point of valid.slice(1)) {
    minLatitude = Math.min(minLatitude, point.latitude);
    maxLatitude = Math.max(maxLatitude, point.latitude);
    minLongitude = Math.min(minLongitude, point.longitude);
    maxLongitude = Math.max(maxLongitude, point.longitude);
  }

  // MapLibre accepts degenerate bounds, but a small envelope gives one point a useful viewport.
  if (minLatitude === maxLatitude) {
    minLatitude = Math.max(-90, minLatitude - 0.04);
    maxLatitude = Math.min(90, maxLatitude + 0.04);
  }
  if (minLongitude === maxLongitude) {
    minLongitude = Math.max(-180, minLongitude - 0.04);
    maxLongitude = Math.min(180, maxLongitude + 0.04);
  }

  return {
    southWest: [minLongitude, minLatitude],
    northEast: [maxLongitude, maxLatitude],
  };
}

export function buildOpenStreetMapRouteUrl(origin: Coordinates, destination: Coordinates): string {
  const url = new URL("https://www.openstreetmap.org/directions");
  url.searchParams.set("engine", "fossgis_osrm_car");
  url.searchParams.set("route", `${origin.latitude},${origin.longitude};${destination.latitude},${destination.longitude}`);
  return url.toString();
}

export function selectedDestinationId(currentId: string | null, destinations: Destination[]): string | null {
  if (currentId && destinations.some((item) => item.id === currentId)) return currentId;
  return destinations[0]?.id ?? null;
}
