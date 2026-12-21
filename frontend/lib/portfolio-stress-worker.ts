import type { PortfolioDistribution } from "./economic-scenario";
self.onmessage = (
  event: MessageEvent<{
    pd: number;
    rho: number;
    lgd: number;
    ead: number;
    loans: number;
    paths: number;
    seed: number;
  }>,
) => {
  try {
    const { pd, rho, lgd, ead, loans, paths, seed } = event.data;
    if (!(
      pd > 0 &&
      pd < 1 &&
      rho >= 0 &&
      rho < 1 &&
      lgd >= 0 &&
      lgd <= 1 &&
      ead > 0 &&
      loans === 10000 &&
      [10000, 50000].includes(paths)
    ))
      throw new Error("Invalid portfolio assumptions.");
    const start = performance.now();
    let state = seed >>> 0,
      spare: number | null = null;
    const uniform = () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return (state + 1) / 4294967297;
    };
    const normal = () => {
      if (spare !== null) {
        const v = spare;
        spare = null;
        return v;
      }
      const r = Math.sqrt(-2 * Math.log(uniform())),
        a = 2 * Math.PI * uniform();
      spare = r * Math.sin(a);
      return r * Math.cos(a);
    };
    // Abramowitz-Stegun normal CDF approximation.
    const cdf = (x: number) => {
      const a = Math.abs(x),
        t = 1 / (1 + 0.2316419 * a);
      const p =
        1 -
        (Math.exp((-a * a) / 2) / Math.sqrt(2 * Math.PI)) *
          t *
          (0.31938153 +
            t *
              (-0.356563782 +
                t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
      return x >= 0 ? p : 1 - p;
    };
    let lo = -8,
      hi = 8;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (cdf(mid) < pd) lo = mid;
      else hi = mid;
    }
    const cutoff = (lo + hi) / 2,
      losses = new Float64Array(paths);
    let done = 0,
      sum = 0;
    const batch = () => {
      const end = Math.min(paths, done + 1000);
      for (let i = done; i < end; i++) {
        const systematic = normal();
        const conditional = cdf(
          (cutoff - Math.sqrt(rho) * systematic) / Math.sqrt(1 - rho),
        );
        // Normal approximation to the conditional binomial, rounded and clipped.
        const defaults = Math.min(
          loans,
          Math.max(
            0,
            Math.round(
              loans * conditional +
                Math.sqrt(loans * conditional * (1 - conditional)) * normal(),
            ),
          ),
        );
        losses[i] = defaults * ead * lgd;
        sum += losses[i];
      }
      done = end;
      self.postMessage({ type: "progress", done, paths });
      if (done < paths) {
        setTimeout(batch, 0);
        return;
      }
      losses.sort();
      const min = losses[0],
        max = losses[paths - 1],
        n = max === min ? 1 : 35;
      const histogram = Array.from({ length: n }, (_, i) => ({
        range: `$${Math.round(min + ((max - min) * i) / n).toLocaleString("en-US")}–$${Math.round(min + ((max - min) * (i + 1)) / n).toLocaleString("en-US")}`,
        scenarios: 0,
      }));
      for (const v of losses)
        histogram[
          max === min
            ? 0
            : Math.min(n - 1, Math.floor(((v - min) / (max - min)) * n))
        ].scenarios++;
      const result: PortfolioDistribution = {
        losses,
        histogram,
        mean: sum / paths,
        p95: losses[Math.floor((paths - 1) * 0.95)],
        p99: losses[Math.floor((paths - 1) * 0.99)],
        elapsedMs: performance.now() - start,
      };
      (
        self as unknown as {
          postMessage: (m: unknown, t: Transferable[]) => void;
        }
      ).postMessage({ type: "complete", result }, [losses.buffer]);
    };
    setTimeout(batch, 0);
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
