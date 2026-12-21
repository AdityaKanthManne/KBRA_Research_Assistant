export type Shock = {
  rates: number;
  unemployment: number;
  gdp: number;
  inflation: number;
  housing: number;
  spreads: number;
};
export const SHOCKS: Record<string, Shock> = {
  Baseline: {
    rates: 0,
    unemployment: 0,
    gdp: 0,
    inflation: 0,
    housing: 0,
    spreads: 0,
  },
  "Recession-style": {
    rates: -100,
    unemployment: 3,
    gdp: -4,
    inflation: -1,
    housing: -15,
    spreads: 150,
  },
  "Inflation shock": {
    rates: 200,
    unemployment: 1,
    gdp: -2,
    inflation: 3,
    housing: -8,
    spreads: 80,
  },
  "Pandemic-style": {
    rates: -150,
    unemployment: 5,
    gdp: -6,
    inflation: -1,
    housing: -5,
    spreads: 200,
  },
  "Financial crisis-style": {
    rates: -200,
    unemployment: 5,
    gdp: -5,
    inflation: -2,
    housing: -20,
    spreads: 250,
  },
  "Rising rates": {
    rates: 200,
    unemployment: 1,
    gdp: -1,
    inflation: 1,
    housing: -10,
    spreads: 75,
  },
};
export const SENSITIVITIES: Record<keyof Shock, number> = {
  rates: 0.12,
  unemployment: 0.35,
  gdp: -0.12,
  inflation: 0.08,
  housing: -0.025,
  spreads: 0.15,
};
export function stressProbability(base: number, shock: Shock) {
  const contributions = Object.fromEntries(
    (Object.keys(shock) as (keyof Shock)[]).map((k) => [
      k,
      (SENSITIVITIES[k] * shock[k]) /
        (k === "rates" || k === "spreads" ? 100 : 1),
    ]),
  ) as Record<keyof Shock, number>;
  const z =
    Math.log(base / (1 - base)) +
    Object.values(contributions).reduce((a, b) => a + b, 0);
  return { pd: 1 / (1 + Math.exp(-z)), contributions };
}
export type PortfolioDistribution = {
  losses: Float64Array;
  histogram: { range: string; scenarios: number }[];
  mean: number;
  p95: number;
  p99: number;
  elapsedMs: number;
};
