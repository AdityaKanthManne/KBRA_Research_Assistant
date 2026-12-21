export type Observation = { id: number; x: number; y: number };
export const SAMPLE: Observation[] = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  x: -4 + (8 * i) / 23,
  y:
    1 +
    0.85 * (-4 + (8 * i) / 23) +
    0.12 * (-4 + (8 * i) / 23) ** 2 +
    Math.sin(i * 2.4) * 0.85,
}));
function inverse(a: number[][]): number[][] | null {
  const n = a.length,
    m = a.map((row, i) => [
      ...row,
      ...Array.from({ length: n }, (_, j) => +(i === j)),
    ]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
    if (Math.abs(m[p][i]) < 1e-10) return null;
    [m[i], m[p]] = [m[p], m[i]];
    const d = m[i][i];
    for (let k = 0; k < 2 * n; k++) m[i][k] /= d;
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const f = m[j][i];
        for (let k = 0; k < 2 * n; k++) m[j][k] -= f * m[i][k];
      }
  }
  return m.map((r) => r.slice(n));
}
export function fitRegression(
  points: Observation[],
  window: number,
  quadratic: boolean,
  penalty: number,
) {
  const ordered = [...points].sort((a, b) => a.id - b.id);
  const recent = ordered.slice(-window);
  const split = Math.max(3, Math.floor(recent.length * 0.8));
  const train = recent.slice(0, split),
    test = recent.slice(split);
  const features = (x: number) => (quadratic ? [1, x, x * x] : [1, x]);
  const n = features(0).length;
  const xtx = Array.from({ length: n }, (_, i) =>
    Array.from(
      { length: n },
      (_, j) =>
        train.reduce((s, p) => s + features(p.x)[i] * features(p.x)[j], 0) +
        (i === j && i > 0 ? penalty : 0),
    ),
  );
  const inv = inverse(xtx);
  if (!inv) return null;
  const xty = Array.from({ length: n }, (_, i) =>
    train.reduce((s, p) => s + features(p.x)[i] * p.y, 0),
  );
  const coefficients = inv.map((row) =>
    row.reduce((s, v, i) => s + v * xty[i], 0),
  );
  const predict = (x: number) =>
    features(x).reduce((s, v, i) => s + v * coefficients[i], 0);
  const sse = train.reduce((s, p) => s + (p.y - predict(p.x)) ** 2, 0);
  const mean = train.reduce((s, p) => s + p.y, 0) / train.length;
  const total = train.reduce((s, p) => s + (p.y - mean) ** 2, 0);
  const rmse = (rows: Observation[]) =>
    rows.length
      ? Math.sqrt(
          rows.reduce((s, p) => s + (p.y - predict(p.x)) ** 2, 0) / rows.length,
        )
      : null;
  const band = (x: number) => {
    if (penalty > 0 || train.length <= n) return null;
    const f = features(x);
    const leverage = f.reduce(
      (s, v, i) => s + v * inv[i].reduce((a, z, j) => a + z * f[j], 0),
      0,
    );
    return 1.96 * Math.sqrt(Math.max(0, (sse / (train.length - n)) * leverage));
  };
  return {
    train,
    test,
    coefficients,
    predict,
    band,
    r2: total ? 1 - sse / total : null,
    trainRmse: rmse(train),
    testRmse: rmse(test),
  };
}
