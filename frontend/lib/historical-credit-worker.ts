import {
  logistic,
  populationStability,
  type HistoricalData,
  type HistoricalFit,
} from "./historical-credit";
function solve(a: number[][], b: number[]) {
  const n = b.length,
    m = a.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
    if (Math.abs(m[p][i]) < 1e-12)
      throw new Error("Singular model information matrix.");
    [m[i], m[p]] = [m[p], m[i]];
    const d = m[i][i];
    for (let k = i; k <= n; k++) m[i][k] /= d;
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const f = m[j][i];
        for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k];
      }
  }
  return m.map((r) => r[n]);
}
self.onmessage = (
  e: MessageEvent<{ data: HistoricalData; penalty: number }>,
) => {
  try {
    const { data, penalty } = e.data;
    const stage = (name: string) => self.postMessage({ type: "stage", name });
    stage("Validating historical records");
    if (
      !Number.isFinite(penalty) ||
      penalty <= 0 ||
      data.rows.length !== 30000 ||
      data.rows.some(
        (r) =>
          r.length !== 6 ||
          r.some((v) => !Number.isFinite(v)) ||
          ![0, 1].includes(r[5]),
      )
    )
      throw new Error("Invalid historical dataset or penalty.");
    const indices = Array.from({ length: data.rows.length }, (_, i) => i);
    let seed = 42;
    for (let i = indices.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor((seed / 4294967296) * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    const train = indices.slice(0, 18000).map((i) => data.rows[i]),
      validation = indices.slice(18000, 24000).map((i) => data.rows[i]),
      test = indices.slice(24000).map((i) => data.rows[i]);
    const means = Array.from(
      { length: 5 },
      (_, j) => train.reduce((s, r) => s + r[j], 0) / train.length,
    );
    const scales = means.map(
      (m, j) =>
        Math.sqrt(
          train.reduce((s, r) => s + (r[j] - m) ** 2, 0) / train.length,
        ) || 1,
    );
    const x = train.map((r) => [
      1,
      ...means.map((m, j) => (r[j] - m) / scales[j]),
    ]);
    const correlations = means.map((_, j) =>
      means.map(
        (_, k) => x.reduce((s, r) => s + r[j + 1] * r[k + 1], 0) / x.length,
      ),
    );
    stage("Estimating penalized logistic regression");
    let beta = Array(6).fill(0) as number[],
      iterations = 0;
    let h: number[][] = [];
    for (iterations = 1; iterations <= 100; iterations++) {
      const g = beta.map((v, j) => (j ? penalty * v : 0));
      h = beta.map((_, j) =>
        beta.map((_, k) => (j === k && j > 0 ? penalty : 0)),
      );
      for (let i = 0; i < x.length; i++) {
        const row = x[i],
          p = logistic(row.reduce((s, v, j) => s + v * beta[j], 0)),
          w = p * (1 - p);
        for (let j = 0; j < 6; j++) {
          g[j] += (p - train[i][5]) * row[j];
          for (let k = 0; k < 6; k++) h[j][k] += w * row[j] * row[k];
        }
      }
      const step = solve(h, g);
      // Limit Newton steps to keep the likelihood optimization stable.
      const factor = Math.max(1, ...step.map((v) => Math.abs(v) / 2));
      beta = beta.map((v, j) => v - step[j] / factor);
      if (Math.max(...step.map(Math.abs)) < 1e-8) break;
    }
    if (iterations > 100) throw new Error("Historical model did not converge.");
    stage("Calculating holdout diagnostics");
    const predict = (r: number[]) =>
      logistic(
        beta[0] +
          means.reduce(
            (s, m, j) => s + (beta[j + 1] * (r[j] - m)) / scales[j],
            0,
          ),
      );
    const predictRows = (rows: number[][]) =>
      rows.map((r) => ({ probability: predict(r), target: r[5] }));
    const v = predictRows(validation),
      t = predictRows(test);
    const standardErrors = beta.map((_, j) =>
      Math.sqrt(
        Math.max(
          0,
          solve(
            h,
            beta.map((_, k) => +(j === k)),
          )[j],
        ),
      ),
    );
    const fit: HistoricalFit = {
      beta,
      standardErrors,
      means,
      scales,
      correlations,
      validation: v,
      test: t,
      trainCount: train.length,
      trainRate: train.reduce((s, r) => s + r[5], 0) / train.length,
      psi: populationStability(
        train.map(predict),
        t.map((r) => r.probability),
      ),
      sourceSha256: data.sourceSha256,
      iterations,
    };
    self.postMessage({ type: "complete", fit });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
