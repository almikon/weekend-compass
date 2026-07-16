import { haversineKm } from "./geo";
import type { Coordinates, DestinationCandidate } from "./types";

export type CandidatePlaceType = "city" | "town" | "village" | "administrative" | "unknown";

export interface RawCandidate extends Coordinates {
  id: string;
  name: string;
  country?: string;
  source: "live" | "fallback";
  placeType: CandidatePlaceType;
  population?: number;
}

export interface CandidateGeneratorConfig {
  radiusKm: number;
  minDistanceKm: number;
  minPopulation: number;
  maxCandidates: number;
  geographicSectors: number;
}

export interface CandidateDiagnostics {
  found: number;
  invalid: number;
  tooClose: number;
  outsideRadius: number;
  insignificant: number;
  duplicates: number;
  eligible: number;
  selected: number;
  filtered: number;
  source: "live" | "fallback" | "mixed";
}

export interface CandidateGenerationResult {
  candidates: DestinationCandidate[];
  diagnostics: CandidateDiagnostics;
}

function normalizedName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("ru")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function bearingDegrees(origin: Coordinates, destination: Coordinates): number {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const toDegrees = (value: number) => (value * 180) / Math.PI;
  const latitude1 = toRadians(origin.latitude);
  const latitude2 = toRadians(destination.latitude);
  const deltaLongitude = toRadians(destination.longitude - origin.longitude);
  const y = Math.sin(deltaLongitude) * Math.cos(latitude2);
  const x =
    Math.cos(latitude1) * Math.sin(latitude2) -
    Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(deltaLongitude);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

function sourceOf(candidates: RawCandidate[]): CandidateDiagnostics["source"] {
  const sources = new Set(candidates.map((candidate) => candidate.source));
  if (sources.size > 1) return "mixed";
  return candidates[0]?.source ?? "live";
}

function isValidCandidate(candidate: RawCandidate): boolean {
  return (
    candidate.name.trim().length >= 2 &&
    Number.isFinite(candidate.latitude) &&
    Number.isFinite(candidate.longitude) &&
    candidate.latitude >= -90 &&
    candidate.latitude <= 90 &&
    candidate.longitude >= -180 &&
    candidate.longitude <= 180 &&
    (candidate.placeType === "city" || candidate.placeType === "town")
  );
}

function isSignificant(candidate: RawCandidate, minPopulation: number): boolean {
  if (candidate.source === "fallback") return true;
  if (candidate.placeType === "city") return candidate.population === undefined || candidate.population >= minPopulation;
  return candidate.population !== undefined && candidate.population >= minPopulation;
}

export function generateCandidates(
  rawCandidates: RawCandidate[],
  origin: Coordinates,
  config: CandidateGeneratorConfig,
): CandidateGenerationResult {
  const diagnostics: CandidateDiagnostics = {
    found: rawCandidates.length,
    invalid: 0,
    tooClose: 0,
    outsideRadius: 0,
    insignificant: 0,
    duplicates: 0,
    eligible: 0,
    selected: 0,
    filtered: 0,
    source: sourceOf(rawCandidates),
  };

  const eligible: Array<RawCandidate & { distanceKm: number }> = [];
  for (const candidate of rawCandidates) {
    if (!isValidCandidate(candidate)) {
      diagnostics.invalid += 1;
      continue;
    }
    const distanceKm = haversineKm(origin, candidate);
    if (distanceKm < config.minDistanceKm) {
      diagnostics.tooClose += 1;
      continue;
    }
    if (distanceKm > config.radiusKm) {
      diagnostics.outsideRadius += 1;
      continue;
    }
    if (!isSignificant(candidate, config.minPopulation)) {
      diagnostics.insignificant += 1;
      continue;
    }
    eligible.push({ ...candidate, name: candidate.name.trim(), distanceKm });
  }

  eligible.sort(
    (a, b) =>
      (b.population ?? 0) - (a.population ?? 0) ||
      a.distanceKm - b.distanceKm ||
      a.name.localeCompare(b.name, "ru"),
  );

  const unique = new Map<string, (typeof eligible)[number]>();
  for (const candidate of eligible) {
    const key = `${normalizedName(candidate.name)}|${normalizedName(candidate.country ?? "")}`;
    if (unique.has(key)) diagnostics.duplicates += 1;
    else unique.set(key, candidate);
  }

  const deduplicated = [...unique.values()];
  diagnostics.eligible = deduplicated.length;
  const sectorCount = Math.max(1, Math.floor(config.geographicSectors));
  const sectors = Array.from({ length: sectorCount }, () => [] as typeof deduplicated);
  for (const candidate of deduplicated) {
    const sector = Math.min(
      sectorCount - 1,
      Math.floor(bearingDegrees(origin, candidate) / (360 / sectorCount)),
    );
    sectors[sector].push(candidate);
  }

  const selected: typeof deduplicated = [];
  let depth = 0;
  while (selected.length < config.maxCandidates) {
    let added = false;
    for (const sector of sectors) {
      if (sector[depth] && selected.length < config.maxCandidates) {
        selected.push(sector[depth]);
        added = true;
      }
    }
    if (!added) break;
    depth += 1;
  }

  const candidates = selected.map(
    ({ population: _population, placeType: _placeType, ...candidate }): DestinationCandidate => candidate,
  );
  diagnostics.selected = candidates.length;
  diagnostics.filtered = diagnostics.found - diagnostics.selected;
  return { candidates, diagnostics };
}
