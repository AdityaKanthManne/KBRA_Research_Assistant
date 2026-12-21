export type SimulationConfig = {
  initial: number;
  drift: number;
  volatility: number;
  days: number;
  paths: number;
  displayed: number;
  seed: number;
  model: "GBM";
};
export type ConvergencePoint = {
  paths: number;
  mean: number;
  standardError: number;
};
export const gbmExpectedMean = (initial: number, drift: number, days: number) =>
  initial * Math.exp((drift * days) / 252);
export type SimulationResult = {
  config: SimulationConfig;
  bins: number;
  logMin: number;
  logMax: number;
  density: Uint32Array;
  peakDensity: Uint32Array;
  drawdownDensity: Uint32Array;
  bands: Float64Array;
  paths: Float32Array;
  shocks: Float32Array;
  terminal: Float64Array;
  peaks: Float64Array;
  drawdowns: Float64Array;
  convergence: ConvergencePoint[];
  mean: number;
  median: number;
  p05: number;
  p95: number;
  elapsedMs: number;
  expectedMean: number;
  meanStandardError: number;
};

export const DEFAULT_SIMULATION: SimulationConfig = {
  initial: 100,
  drift: 0.08,
  volatility: 0.25,
  days: 252,
  paths: 10000,
  displayed: 1000,
  seed: 42,
  model: "GBM",
};
export function validateSimulation(c: SimulationConfig) {
  if (
    !Number.isFinite(c.initial) ||
    c.initial <= 0 ||
    c.initial > 1e7 ||
    !Number.isFinite(c.drift) ||
    Math.abs(c.drift) > 2 ||
    !Number.isFinite(c.volatility) ||
    c.volatility < 0 ||
    c.volatility > 2 ||
    ![21, 63, 126, 252, 504].includes(c.days) ||
    ![100, 1000, 5000, 10000, 50000, 100000].includes(c.paths) ||
    ![25, 100, 500, 1000, 2000].includes(c.displayed) ||
    !Number.isInteger(c.seed) ||
    c.seed < 0 ||
    c.seed > 4294967295 ||
    c.model !== "GBM"
  )
    throw new Error("Check the simulation parameters.");
}
export function pathDetails(
  result: SimulationResult,
  id: number,
  day: number,
  threshold: number,
) {
  const c = result.config;
  if (!Number.isInteger(id) || id < 1 || id > Math.min(c.displayed, c.paths))
    return null;
  const end = Math.max(0, Math.min(c.days, Math.floor(day)));
  const offset = (id - 1) * (c.days + 1);
  let high = c.initial,
    low = c.initial,
    dd = 0,
    crossing: number | null = c.initial >= threshold ? 0 : null;
  for (let d = 1; d <= end; d++) {
    const p = result.paths[offset + d];
    high = Math.max(high, p);
    low = Math.min(low, p);
    dd = Math.max(dd, 1 - p / high);
    if (crossing === null && p >= threshold) crossing = d;
  }
  const last = result.paths[offset + end];
  return {
    last,
    high,
    low,
    drawdown: dd,
    totalReturn: last / c.initial - 1,
    crossing,
  };
}
export function countAbove(
  sorted: Float64Array,
  value: number,
  inclusive = false,
) {
  let lo = 0,
    hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sorted[mid] < value || (!inclusive && sorted[mid] === value))
      lo = mid + 1;
    else hi = mid;
  }
  return sorted.length - lo;
}
