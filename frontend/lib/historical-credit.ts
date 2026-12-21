export type HistoricalData = {
  source: string;
  license: string;
  sourceSha256: string;
  features: string[];
  rows: number[][];
};
export type HistoricalPrediction = { probability: number; target: number };
export type HistoricalFit = {
  beta: number[];
  standardErrors: number[];
  means: number[];
  scales: number[];
  correlations: number[][];
  validation: HistoricalPrediction[];
  test: HistoricalPrediction[];
  trainCount: number;
  trainRate: number;
  psi: number;
  sourceSha256: string;
  iterations: number;
};
export const logistic = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
export function diagnostics(rows: HistoricalPrediction[]) {
  const positives = rows.reduce((s, r) => s + r.target, 0),
    negatives = rows.length - positives;
  const sorted = [...rows].sort((a, b) => b.probability - a.probability);
  let tp = 0,
    fp = 0,
    auc = 0,
    ap = 0,
    ks = 0;
  for (let i = 0; i < sorted.length;) {
    let j = i,
      dt = 0,
      df = 0;
    while (
      j < sorted.length &&
      sorted[j].probability === sorted[i].probability
    ) {
      if (sorted[j].target) dt++;
      else df++;
      j++;
    }
    const oldTp = tp,
      oldFp = fp;
    tp += dt;
    fp += df;
    if (positives && negatives) {
      auc += (((fp - oldFp) / negatives) * (tp + oldTp)) / (2 * positives);
      ks = Math.max(ks, Math.abs(tp / positives - fp / negatives));
    }
    if (positives) ap += (((tp - oldTp) / positives) * tp) / (tp + fp);
    i = j;
  }
  const bins = Array.from({ length: 10 }, () => ({
    count: 0,
    predicted: 0,
    observed: 0,
  }));
  let brier = 0;
  for (const r of rows) {
    brier += (r.probability - r.target) ** 2;
    const bin = bins[Math.min(9, Math.floor(r.probability * 10))];
    bin.count++;
    bin.predicted += r.probability;
    bin.observed += r.target;
  }
  return {
    auc: positives && negatives ? auc : null,
    averagePrecision: positives ? ap : null,
    ks: positives && negatives ? ks : null,
    brier: brier / rows.length,
    positives,
    calibration: bins.map((b) => ({
      count: b.count,
      predicted: b.count ? b.predicted / b.count : 0,
      observed: b.count ? b.observed / b.count : 0,
    })),
  };
}
export function populationStability(reference: number[], current: number[]) {
  const counts = (values: number[]) => {
    const bins = Array(10).fill(0) as number[];
    values.forEach((p) => bins[Math.max(0, Math.min(9, Math.floor(p * 10)))]++);
    // Add a half-count to avoid infinite log ratios in empty bins.
    return bins.map((n) => (n + 0.5) / (values.length + 5));
  };
  const a = counts(reference),
    b = counts(current);
  return b.reduce((s, v, i) => s + (v - a[i]) * Math.log(v / a[i]), 0);
}
