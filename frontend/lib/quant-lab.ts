import type { Price } from "./research";

const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const variance = (a: number[]) => {
  const m = mean(a);
  return mean(a.map((v) => (v - m) ** 2));
};
const quantile = (sorted: number[], p: number) =>
  sorted[Math.floor((sorted.length - 1) * p)];

export function creditLoss(pd: number, lgd: number, ead: number) {
  return pd * lgd * ead;
}
export function waterfall(cash: number, seniorDue: number, mezzDue: number) {
  const senior = Math.min(cash, seniorDue);
  const mezzanine = Math.min(cash - senior, mezzDue);
  return {
    senior,
    mezzanine,
    residual: cash - senior - mezzanine,
    shortfall: seniorDue + mezzDue - senior - mezzanine,
  };
}
export function simulateTerminal(
  initial: number,
  drift: number,
  vol: number,
  days: number,
  count = 3000,
) {
  // Seeded pseudo-random stream makes scenario comparisons reproducible.
  let seed = 42;
  const uniform = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return (seed + 1) / 4294967297;
  };
  const terminal: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < count; i++) {
    const z =
      Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
    const t = days / 252;
    normals.push(z);
    terminal.push(
      initial *
        Math.exp((drift - (vol * vol) / 2) * t + vol * Math.sqrt(t) * z),
    );
  }
  terminal.sort((a, b) => a - b);
  normals.sort((a, b) => a - b);
  const bands = Array.from({ length: 13 }, (_, i) => {
    const day = (days * i) / 12;
    const t = day / 252;
    const price = (p: number) =>
      initial *
      Math.exp(
        (drift - (vol * vol) / 2) * t +
          vol * Math.sqrt(t) * quantile(normals, p),
      );
    return {
      day: Number(day.toFixed(1)),
      p05: price(0.05),
      median: price(0.5),
      p95: price(0.95),
    };
  });
  const min = terminal[0],
    max = terminal[terminal.length - 1];
  const binCount = max === min ? 1 : 14;
  const width = (max - min) / binCount;
  const histogram = Array.from({ length: binCount }, (_, i) => ({
    range: `$${(min + i * width).toFixed(0)}–$${(min + (i + 1) * width).toFixed(0)}`,
    draws: 0,
  }));
  for (const value of terminal) {
    const index = width
      ? Math.min(binCount - 1, Math.floor((value - min) / width))
      : 0;
    histogram[index].draws++;
  }
  return {
    p05: quantile(terminal, 0.05),
    median: quantile(terminal, 0.5),
    p95: quantile(terminal, 0.95),
    below: terminal.filter((v) => v < initial).length / count,
    bands,
    histogram,
  };
}
export function portfolioRisk(
  asset: Price[],
  benchmark: Price[],
  weight: number,
) {
  const b = new Map(benchmark.map((p) => [p.date, p.close]));
  const aligned = asset.filter((p) => b.has(p.date));
  if (aligned.length < 31) return null;
  const a = aligned.slice(1).map((p, i) => p.close / aligned[i].close - 1);
  const r = aligned
    .slice(1)
    .map((p, i) => b.get(p.date)! / b.get(aligned[i].date)! - 1);
  const combined = a.map((v, i) => weight * v + (1 - weight) * r[i]);
  const sorted = [...combined].sort((x, y) => x - y);
  const split = Math.floor(combined.length * 0.8);
  const train = combined.slice(0, split),
    holdout = combined.slice(split);
  return {
    observations: combined.length,
    annualVol: Math.sqrt(variance(combined) * 252),
    annualMean: mean(combined) * 252,
    dailyVar95: -quantile(sorted, 0.05),
    trainVol: Math.sqrt(variance(train) * 252),
    holdoutVol: Math.sqrt(variance(holdout) * 252),
    splitDate: aligned[split + 1].date,
  };
}
