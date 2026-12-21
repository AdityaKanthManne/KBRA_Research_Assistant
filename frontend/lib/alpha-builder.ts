import type { Price } from "./research";

export type AlphaConfig = {
  momentum: number;
  reversal: number;
  lowVol: number;
  window: number;
  threshold: number;
  costBps: number;
};
export const DEFAULT_ALPHA: AlphaConfig = {
  momentum: 1,
  reversal: 0,
  lowVol: 0,
  window: 20,
  threshold: 0,
  costBps: 10,
};
const average = (values: number[]) =>
  values.reduce((a, b) => a + b, 0) / values.length;

// Signals at close t use only prices through t. The position earns the next return.
export function runAlpha(
  prices: Price[],
  benchmark: Price[],
  config: AlphaConfig,
) {
  const b = new Map(benchmark.map((p) => [p.date, p.close]));
  const aligned = prices.filter(
    (p) => b.has(p.date) && p.close > 0 && b.get(p.date)! > 0,
  );
  const w = Math.max(5, Math.round(config.window));
  if (aligned.length < w + 31) return null;
  const daily = aligned.slice(1).map((p, i) => p.close / aligned[i].close - 1);
  const points: { date: string; Strategy: number; Benchmark: number }[] = [];
  const observations: { strategy: number; benchmark: number }[] = [];
  let equity = 1,
    benchmarkEquity = 1,
    previous = 0,
    trades = 0;
  points.push({ date: aligned[w].date, Strategy: 1, Benchmark: 1 });
  for (let t = w; t < aligned.length - 1; t++) {
    const history = daily.slice(t - w, t);
    const momentum = aligned[t].close / aligned[t - w].close - 1;
    const last = history[history.length - 1];
    const mean = average(history);
    const volatility = Math.sqrt(average(history.map((r) => (r - mean) ** 2)));
    // Normalize factors to daily volatility units to make weights comparable.
    const unit = Math.max(volatility, 0.000001);
    const score =
      (config.momentum * momentum) / (unit * Math.sqrt(w)) -
      (config.reversal * last) / unit -
      (config.lowVol * volatility) / 0.02;
    const position = score > config.threshold ? 1 : 0;
    const turnover = Math.abs(position - previous);
    trades += turnover;
    const market = aligned[t + 1].close / aligned[t].close - 1;
    const bench = b.get(aligned[t + 1].date)! / b.get(aligned[t].date)! - 1;
    const strategy = position * market - (turnover * config.costBps) / 10000;
    equity *= 1 + strategy;
    benchmarkEquity *= 1 + bench;
    observations.push({ strategy, benchmark: bench });
    points.push({
      date: aligned[t + 1].date,
      Strategy: equity,
      Benchmark: benchmarkEquity,
    });
    previous = position;
  }
  const summarize = (rows: typeof observations) => {
    if (rows.length < 2) return null;
    const s = rows.map((r) => r.strategy),
      m = rows.map((r) => r.benchmark);
    const sm = average(s),
      bm = average(m);
    const variance = average(m.map((v) => (v - bm) ** 2));
    const beta = variance
      ? average(m.map((v, i) => (v - bm) * (s[i] - sm))) / variance
      : null;
    return {
      alpha: beta === null ? null : (sm - beta * bm) * 252,
      beta,
      volatility: Math.sqrt(average(s.map((v) => (v - sm) ** 2)) * 252),
      annualReturn:
        Math.pow(
          s.reduce((v, r) => v * (1 + r), 1),
          252 / s.length,
        ) - 1,
    };
  };
  const split = Math.floor(observations.length * 0.8);
  return {
    points,
    metrics: summarize(observations)!,
    holdout: summarize(observations.slice(split)),
    splitDate: points[split].date,
    trades,
    observations: observations.length,
  };
}
