import type { Price } from "./research";

self.onmessage = (
  event: MessageEvent<{ prices: Price[]; lags: number; lambda: number }>,
) => {
  try {
    const { prices, lags, lambda } = event.data;
    const start = performance.now();
    const progress = (
      stage: string,
      iteration: number,
      loss?: number,
      validation?: number,
    ) =>
      self.postMessage({
        type: "progress",
        stage,
        iteration,
        loss,
        validation,
        elapsed: performance.now() - start,
      });
    progress("Preparing lagged returns", 0);
    const returns = prices
      .slice(1)
      .map((p, i) => p.close / prices[i].close - 1);
    if (returns.length < lags + 40 || lags < 1 || lags > 20 || lambda <= 0)
      throw new Error("Insufficient observations or invalid parameters.");
    const rows = returns
      .slice(lags)
      .map((y, i) => ({
        y,
        x: Array.from({ length: lags }, (_, j) => returns[i + lags - j - 1]),
      }));
    const split = Math.floor(rows.length * 0.8),
      train = rows.slice(0, split),
      test = rows.slice(split);
    const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
    const means = Array.from({ length: lags }, (_, j) =>
      avg(train.map((r) => r.x[j])),
    );
    const scales = means.map(
      (m, j) => Math.sqrt(avg(train.map((r) => (r.x[j] - m) ** 2))) || 1,
    );
    const ym = avg(train.map((r) => r.y)),
      ys = Math.sqrt(avg(train.map((r) => (r.y - ym) ** 2))) || 1;
    const norm = (r: (typeof rows)[number]) => ({
      x: r.x.map((v, j) => (v - means[j]) / scales[j]),
      y: (r.y - ym) / ys,
    });
    const tr = train.map(norm),
      te = test.map(norm);
    const results = [];
    for (const method of ["OLS", "Ridge", "Lasso"] as const) {
      progress("Fitting " + method, 0);
      const weights = Array(lags).fill(0) as number[];
      const residual = tr.map((r) => r.y);
      let converged = false,
        iteration = 0;
      const mse = (set: typeof tr) =>
        avg(
          set.map(
            (r) => (r.y - r.x.reduce((s, v, j) => s + v * weights[j], 0)) ** 2,
          ),
        );
      for (iteration = 1; iteration <= 500; iteration++) {
        let change = 0;
        for (let j = 0; j < lags; j++) {
          const old = weights[j];
          const xx = avg(tr.map((r) => r.x[j] ** 2));
          const xy = avg(
            tr.map((r, i) => r.x[j] * (residual[i] + r.x[j] * old)),
          );
          const value =
            xx === 0
              ? 0
              : method === "Ridge"
                ? xy / (xx + lambda)
                : method === "Lasso"
                  ? (Math.sign(xy) * Math.max(0, Math.abs(xy) - lambda)) / xx
                  : xy / xx;
          weights[j] = value;
          change = Math.max(change, Math.abs(value - old));
          for (let i = 0; i < tr.length; i++)
            residual[i] += tr[i].x[j] * (old - value);
        }
        if (iteration === 1 || iteration % 10 === 0)
          progress("Fitting " + method, iteration, mse(tr), mse(te));
        if (change < 1e-8) {
          converged = true;
          break;
        }
      }
      results.push({
        method,
        iterations: Math.min(iteration, 500),
        converged,
        trainRmse: Math.sqrt(mse(tr)) * ys,
        testRmse: Math.sqrt(mse(te)) * ys,
        coefficients: weights.map((v, j) => (v * ys) / scales[j]),
        intercept:
          ym -
          weights.reduce((s, v, j) => s + (v * ys * means[j]) / scales[j], 0),
      });
    }
    self.postMessage({
      type: "complete",
      results,
      train: train.length,
      test: test.length,
      splitDate: prices[prices.length - test.length].date,
      elapsed: performance.now() - start,
    });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
