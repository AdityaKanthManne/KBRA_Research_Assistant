import {
  validateSimulation,
  type SimulationConfig,
  type SimulationResult,
  type ConvergencePoint,
} from "./monte-carlo";

self.onmessage = (event: MessageEvent<{ config: SimulationConfig }>) => {
  try {
    run(event.data.config);
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};

function run(c: SimulationConfig) {
  const started = performance.now();
  validateSimulation(c);
  const stage = (name: string) => self.postMessage({ type: "stage", name });
  stage("Initializing random generator");
  // Mulberry32 and Box–Muller. The stream is path-major and independent of displayed count.
  let state = c.seed >>> 0;
  const uniform = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const z = spare;
      spare = null;
      return z;
    }
    const r = Math.sqrt(-2 * Math.log(uniform())),
      theta = 2 * Math.PI * uniform();
    spare = r * Math.sin(theta);
    return r * Math.cos(theta);
  };
  const dt = 1 / 252;
  const mu = (c.drift - (c.volatility * c.volatility) / 2) * dt;
  const sigma = c.volatility * Math.sqrt(dt);
  const t = c.days / 252;
  // Bins are in log-return space. Values outside the range accumulate in edge bins.
  const center = (c.drift - (c.volatility * c.volatility) / 2) * t;
  const spread = Math.max(0.04, 6 * c.volatility * Math.sqrt(t));
  const logMin = Math.min(0, center) - spread,
    logMax = Math.max(0, center) + spread;
  const bins = 96,
    scale = bins / (logMax - logMin);
  const bin = (v: number) =>
    Math.max(0, Math.min(bins - 1, Math.floor((v - logMin) * scale)));
  const nDays = c.days + 1,
    shown = Math.min(c.displayed, c.paths);
  const density = new Uint32Array(nDays * bins),
    peakDensity = new Uint32Array(nDays * bins);
  const drawdownDensity = new Uint32Array(nDays * 50);
  const paths = new Float32Array(shown * nDays),
    shocks = new Float32Array(shown * c.days);
  const terminal = new Float64Array(c.paths),
    peaks = new Float64Array(c.paths),
    drawdowns = new Float64Array(c.paths);
  const convergence: ConvergencePoint[] = [];
  let sum = 0,
    sumSquares = 0,
    completed = 0;
  const batch = Math.max(100, Math.ceil(c.paths / 50));
  stage("Generating simulation paths");
  const processBatch = () => {
    const limit = Math.min(c.paths, completed + batch);
    for (let i = completed; i < limit; i++) {
      let log = 0,
        peak = 0,
        maxDD = 0;
      const offset = i * nDays;
      if (i < shown) paths[offset] = c.initial;
      density[bin(0)]++;
      peakDensity[bin(0)]++;
      drawdownDensity[0]++;
      for (let d = 1; d <= c.days; d++) {
        const z = normal();
        log += mu + sigma * z;
        if (log > peak) peak = log;
        const dd = 1 - Math.exp(log - peak);
        if (dd > maxDD) maxDD = dd;
        density[d * bins + bin(log)]++;
        peakDensity[d * bins + bin(peak)]++;
        drawdownDensity[d * 50 + Math.min(49, Math.floor(maxDD * 50))]++;
        if (i < shown) {
          paths[offset + d] = c.initial * Math.exp(log);
          shocks[i * c.days + d - 1] = z;
        }
      }
      terminal[i] = c.initial * Math.exp(log);
      peaks[i] = c.initial * Math.exp(peak);
      drawdowns[i] = maxDD;
      sum += terminal[i];
      sumSquares += terminal[i] * terminal[i];
    }
    completed = limit;
    convergence.push({ paths: completed, mean: sum / completed });
    self.postMessage({
      type: "progress",
      completed,
      total: c.paths,
      elapsedMs: performance.now() - started,
      expectedMean: c.initial * Math.exp((c.drift * c.days) / 252),
      meanStandardError:
        c.volatility === 0
          ? 0
          : Math.sqrt(
              Math.max(
                0,
                (sumSquares - (sum * sum) / c.paths) / (c.paths - 1),
              ) / c.paths,
            ),
    });
    if (completed < c.paths) {
      setTimeout(processBatch, 0);
      return;
    }
    stage("Calculating percentiles and risk metrics");
    terminal.sort();
    peaks.sort();
    drawdowns.sort();
    const bands = new Float64Array(nDays * 5);
    const probabilities = [0.05, 0.25, 0.5, 0.75, 0.95];
    for (let d = 0; d < nDays; d++) {
      let b = 0,
        cumulative = 0;
      for (let q = 0; q < 5; q++) {
        const target = probabilities[q] * c.paths;
        while (b < bins - 1 && cumulative + density[d * bins + b] < target) {
          cumulative += density[d * bins + b];
          b++;
        }
        const count = density[d * bins + b];
        const fraction = count
          ? Math.max(0, Math.min(1, (target - cumulative) / count))
          : 0.5;
        const logValue = logMin + (b + fraction) / scale;
        bands[d * 5 + q] =
          c.volatility === 0
            ? c.initial * Math.exp((c.drift * d) / 252)
            : d === 0
              ? c.initial
              : c.initial * Math.exp(logValue);
      }
    }
    const quantile = (p: number) =>
      terminal[Math.floor((terminal.length - 1) * p)];
    const result: SimulationResult = {
      config: c,
      bins,
      logMin,
      logMax,
      density,
      peakDensity,
      drawdownDensity,
      bands,
      paths,
      shocks,
      terminal,
      peaks,
      drawdowns,
      convergence,
      mean: sum / c.paths,
      expectedMean: c.initial * Math.exp(c.drift * t),
      meanStandardError: Math.sqrt(
        Math.max(
          0,
          (sumSquares - (sum * sum) / c.paths) / Math.max(1, c.paths - 1),
        ) / c.paths,
      ),
      median: quantile(0.5),
      p05: quantile(0.05),
      p95: quantile(0.95),
      elapsedMs: performance.now() - started,
    };
    const transfer = [
      density,
      peakDensity,
      drawdownDensity,
      bands,
      paths,
      shocks,
      terminal,
      peaks,
      drawdowns,
    ].map((a) => a.buffer);
    (
      self as unknown as {
        postMessage: (message: unknown, transfer: Transferable[]) => void;
      }
    ).postMessage({ type: "complete", result }, transfer);
  };
  setTimeout(processBatch, 0);
}
