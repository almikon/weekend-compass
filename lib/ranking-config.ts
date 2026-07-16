export interface RankingWeights {
  weather: number;
  travel: number;
  attractions: number;
  preference: number;
}

export interface RankingConfig {
  weights: RankingWeights;
}

export function validateRankingWeights(weights: RankingWeights): RankingWeights {
  const values = Object.values(weights);
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new Error("Ranking weights must be finite values between 0 and 1.");
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  if (Math.abs(total - 1) > Number.EPSILON * 10) {
    throw new Error(`Ranking weights must add up to 1; received ${total}.`);
  }

  return weights;
}

export const DEFAULT_RANKING_CONFIG: RankingConfig = Object.freeze({
  weights: Object.freeze(
    validateRankingWeights({
      weather: 0.45,
      travel: 0.25,
      attractions: 0.15,
      preference: 0.15,
    }),
  ),
});
