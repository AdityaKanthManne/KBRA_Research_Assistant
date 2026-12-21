import type { PortfolioDistribution } from "./economic-scenario";
export const CASE_BALANCE = 500_000_000;
export const CASE_LOANS = 10000;
export type CaseAssumptions = {
  basePd: number;
  baseLgd: number;
  stressLgd: number;
  unemployment: number;
  gdp: number;
  rates: number;
  housing: number;
  rho: number;
};
export const DEFAULT_CASE: CaseAssumptions = {
  basePd: 0.032,
  baseLgd: 0.35,
  stressLgd: 0.55,
  unemployment: 3,
  gdp: -3,
  rates: 150,
  housing: -10,
  rho: 0.2,
};
export function caseShock(c: CaseAssumptions) {
  return {
    unemployment: c.unemployment,
    gdp: c.gdp,
    rates: c.rates,
    housing: c.housing,
    inflation: 0,
    spreads: 0,
  };
}
export function trancheLoss(loss: number) {
  // Static capital structure, with first-loss equity followed by mezzanine and senior.
  const equity = Math.min(CASE_BALANCE * 0.05, Math.max(0, loss));
  const mezz = Math.min(CASE_BALANCE * 0.25, Math.max(0, loss - equity));
  const senior = Math.min(
    CASE_BALANCE * 0.7,
    Math.max(0, loss - equity - mezz),
  );
  return { equity, mezz, senior };
}
export function summarizeCase(
  pd: number,
  lgd: number,
  distribution: PortfolioDistribution,
) {
  const expected = CASE_BALANCE * pd * lgd;
  const variance =
    distribution.losses.reduce((s, v) => s + (v - distribution.mean) ** 2, 0) /
    distribution.losses.length;
  const quantiles = Array.from(
    { length: 101 },
    (_, i) =>
      distribution.losses[
        Math.floor(((distribution.losses.length - 1) * i) / 100)
      ],
  );
  const trancheRisk = {
    equity: { loss: 0, events: 0 },
    mezz: { loss: 0, events: 0 },
    senior: { loss: 0, events: 0 },
  };
  for (const loss of distribution.losses) {
    const t = trancheLoss(loss);
    for (const k of ["equity", "mezz", "senior"] as const) {
      trancheRisk[k].loss += t[k] / distribution.losses.length;
      if (t[k] > 0) trancheRisk[k].events++;
    }
  }
  return {
    pd,
    lgd,
    expected,
    mean: distribution.mean,
    unexpected: Math.sqrt(variance),
    p99: distribution.p99,
    trancheRisk,
    tranche: trancheLoss(distribution.p99),
    enhancement: distribution.p99 / CASE_BALANCE,
    quantiles,
  };
}
