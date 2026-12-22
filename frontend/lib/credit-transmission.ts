import { randomStream, sigmoid, type MortgageLoan } from "./mortgage-data";

export type MacroScenario = {
  name: string;
  unemployment: number;
  gdp: number;
  housing: number;
  rates: number;
  recovery: number;
  rho: number;
  recoverySpread: number;
  lag: number;
  prepay: number;
};
export const SCENARIOS: Record<string, MacroScenario> = {
  Baseline: {
    name: "Baseline",
    unemployment: 4,
    gdp: 2.5,
    housing: 3,
    rates: 0,
    recovery: 0.6,
    rho: 0.15,
    recoverySpread: 0,
    lag: 6,
    prepay: 0.08,
  },
  Mild: {
    name: "Mild recession",
    unemployment: 6,
    gdp: 0,
    housing: -5,
    rates: 100,
    recovery: 0.5,
    rho: 0.2,
    recoverySpread: 0,
    lag: 6,
    prepay: 0.08,
  },
  Severe: {
    name: "Severe recession",
    unemployment: 9,
    gdp: -3,
    housing: -20,
    rates: 250,
    recovery: 0.4,
    rho: 0.3,
    recoverySpread: 0,
    lag: 6,
    prepay: 0.08,
  },
  Extreme: {
    name: "Extreme stress",
    unemployment: 13,
    gdp: -6,
    housing: -35,
    rates: 400,
    recovery: 0.25,
    rho: 0.45,
    recoverySpread: 0,
    lag: 12,
    prepay: 0.04,
  },
};
export const TRANSMISSION = {
  unemployment: 0.2,
  gdp: -0.08,
  housing: -0.025,
  rates: 0.06,
};
export const logit = (p: number) =>
  Math.log(
    Math.max(1e-9, Math.min(1 - 1e-9, p)) /
      (1 - Math.max(1e-9, Math.min(1 - 1e-9, p))),
  );
export function macroShift(s: MacroScenario) {
  // Levels are measured against the documented baseline. Rates are per 100 bps.
  return (
    TRANSMISSION.unemployment * (s.unemployment - 4) +
    TRANSMISSION.gdp * (s.gdp - 2.5) +
    TRANSMISSION.housing * (s.housing - 3) +
    (TRANSMISSION.rates * s.rates) / 100
  );
}
export function stressProbabilities(base: number[], s: MacroScenario) {
  const shift = macroShift(s);
  return base.map((p) => sigmoid(logit(p) + shift));
}
export function expectedLoss(pd: number, lgd: number, ead: number) {
  if (
    ![pd, lgd, ead].every(Number.isFinite) ||
    pd < 0 ||
    pd > 1 ||
    lgd < 0 ||
    lgd > 1 ||
    ead < 0
  )
    throw new Error("Invalid expected loss inputs.");
  return pd * lgd * ead;
}
export type Tranche = { name: string; principal: number; coupon: number };
export const DEFAULT_TRANCHES: Tranche[] = [
  { name: "Senior A", principal: 350000000, coupon: 0.045 },
  { name: "Mezzanine B", principal: 75000000, coupon: 0.065 },
  { name: "Junior C", principal: 50000000, coupon: 0.09 },
  { name: "Equity", principal: 25000000, coupon: 0 },
];
export function allocateLoss(
  loss: number,
  tranches: Tranche[] = DEFAULT_TRANCHES,
) {
  if (
    !Number.isFinite(loss) ||
    loss < 0 ||
    tranches.some((t) => !Number.isFinite(t.principal) || t.principal < 0)
  )
    throw new Error("Invalid capital loss inputs.");
  let remaining = loss;
  const result = tranches.map((t) => ({ name: t.name, loss: 0 }));
  for (let i = tranches.length - 1; i >= 0; i--) {
    const amount = Math.min(tranches[i].principal, remaining);
    result[i].loss = amount;
    remaining -= amount;
  }
  return result;
}
export function seniorAttachment(tranches: Tranche[]) {
  return tranches.slice(1).reduce((s, t) => s + t.principal, 0);
}
export function normalCdf(z: number) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const p =
    1 -
    (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
      t *
      (0.31938153 +
        t *
          (-0.356563782 +
            t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? p : 1 - p;
}
export function inverseNormal(p: number) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;
  let lo = -8,
    hi = 8;
  for (let i = 0; i < 55; i++) {
    const m = (lo + hi) / 2;
    if (normalCdf(m) < p) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
export type LossSummary = {
  mean: number;
  std: number;
  se: number;
  p50: number;
  p90: number;
  p95: number;
  p99: number;
  p999: number;
  es99: number;
  losses: Float64Array;
  expected: number;
  tranche: { name: string; meanLoss: number; probability: number }[];
  samples: {
    index: number;
    loss: number;
    defaults: number;
    ids: string[];
    recovery: number;
  }[];
  elapsedMs: number;
  convergence: { count: number; mean: number }[];
};
export type SimulationInput = {
  loans: MortgageLoan[];
  base: number[];
  stress: number[];
  scenario: MacroScenario;
  paths: number;
  seed: number;
};
export function simulateCredit(
  input: SimulationInput,
  onProgress?: (done: number) => void,
): { base: LossSummary; stress: LossSummary } {
  const iterator = creditSimulationSteps(input);
  let step = iterator.next();
  while (!step.done) {
    onProgress?.(step.value);
    step = iterator.next();
  }
  onProgress?.(input.paths);
  return step.value;
}
export function* creditSimulationSteps(
  input: SimulationInput,
): Generator<number, { base: LossSummary; stress: LossSummary }, void> {
  const { loans, base, stress, scenario, paths, seed } = input;
  if (
    !loans.length ||
    base.length !== loans.length ||
    stress.length !== loans.length ||
    !Number.isInteger(paths) ||
    paths < 100 ||
    paths > 100000 ||
    scenario.rho < 0 ||
    scenario.rho >= 1 ||
    scenario.recovery < 0 ||
    scenario.recovery > 1 ||
    scenario.recoverySpread < 0 ||
    scenario.recoverySpread > 1 ||
    [...base, ...stress].some((p) => !Number.isFinite(p) || p < 0 || p > 1)
  )
    throw new Error("Invalid credit simulation inputs.");
  const started = performance.now(),
    rng = randomStream(seed);
  const bcut = Float64Array.from(base, inverseNormal),
    scut = Float64Array.from(stress, inverseNormal);
  const balances = Float64Array.from(loans, (l) => l.current_balance);
  const bl = new Float64Array(paths),
    sl = new Float64Array(paths);
  const bs = {
    samples: [] as LossSummary["samples"],
    worst: null as LossSummary["samples"][number] | null,
  };
  const ss = {
    samples: [] as LossSummary["samples"],
    worst: null as LossSummary["samples"][number] | null,
  };
  // The same latent draws are used for both scenarios. Baseline uses rho=.15.
  const br = Math.sqrt(0.15),
    bi = Math.sqrt(0.85),
    sr = Math.sqrt(scenario.rho),
    si = Math.sqrt(1 - scenario.rho);
  const spread = Math.min(
    scenario.recoverySpread,
    scenario.recovery,
    1 - scenario.recovery,
  );
  for (let s = 0; s < paths; s++) {
    const systematic = rng.normal(),
      recovery = scenario.recovery + (2 * rng.uniform() - 1) * spread;
    let b = 0,
      t = 0,
      bd = 0,
      sd = 0;
    const bIds: string[] = [],
      sIds: string[] = [];
    for (let i = 0; i < loans.length; i++) {
      const epsilon = rng.normal();
      if (br * systematic + bi * epsilon < bcut[i]) {
        b += balances[i] * 0.4;
        bd++;
        if (bIds.length < 20) bIds.push(loans[i].loan_id);
      }
      if (sr * systematic + si * epsilon < scut[i]) {
        t += balances[i] * (1 - recovery);
        sd++;
        if (sIds.length < 20) sIds.push(loans[i].loan_id);
      }
    }
    bl[s] = b;
    sl[s] = t;
    const record = (
      loss: number,
      defaults: number,
      ids: string[],
      rec: number,
    ) => ({ index: s, loss, defaults, ids, recovery: rec });
    if (s < 5 || !bs.worst || b > bs.worst.loss) {
      const v = record(b, bd, bIds, 0.6);
      if (s < 5) bs.samples.push(v);
      if (!bs.worst || b > bs.worst.loss) bs.worst = v;
    }
    if (s < 5 || !ss.worst || t > ss.worst.loss) {
      const v = record(t, sd, sIds, recovery);
      if (s < 5) ss.samples.push(v);
      if (!ss.worst || t > ss.worst.loss) ss.worst = v;
    }
    if ((s + 1) % 250 === 0) yield s + 1;
  }
  const summarize = (
    losses: Float64Array,
    probs: number[],
    recovery: number,
    records: typeof bs,
  ): LossSummary => {
    const mean = losses.reduce((s, v) => s + v, 0) / paths;
    let running = 0;
    const convergence: { count: number; mean: number }[] = [];
    const marks = new Set([
      10,
      25,
      50,
      100,
      250,
      500,
      1000,
      2500,
      5000,
      10000,
      25000,
      50000,
      100000,
      paths,
    ]);
    for (let i = 0; i < paths; i++) {
      running += losses[i];
      if (marks.has(i + 1))
        convergence.push({ count: i + 1, mean: running / (i + 1) });
    }
    const std = Math.sqrt(
      losses.reduce((s, v) => s + (v - mean) ** 2, 0) / paths,
    );
    losses.sort();
    const q = (p: number) => losses[Math.floor((paths - 1) * p)];
    const tail = losses.slice(Math.floor(paths * 0.99));
    const capital = DEFAULT_TRANCHES.map((t) => ({
      name: t.name,
      meanLoss: 0,
      probability: 0,
    }));
    for (const loss of losses)
      allocateLoss(loss).forEach((t, i) => {
        capital[i].meanLoss += t.loss / paths;
        if (t.loss > 0) capital[i].probability += 1 / paths;
      });
    return {
      mean,
      std,
      se: std / Math.sqrt(paths - 1),
      p50: q(0.5),
      p90: q(0.9),
      p95: q(0.95),
      p99: q(0.99),
      p999: q(0.999),
      es99: tail.reduce((s, v) => s + v, 0) / tail.length,
      losses,
      expected: probs.reduce(
        (s, p, i) => s + balances[i] * p * (1 - recovery),
        0,
      ),
      tranche: capital,
      samples: [...records.samples, ...(records.worst ? [records.worst] : [])],
      elapsedMs: performance.now() - started,
      convergence,
    };
  };
  return {
    base: summarize(bl, base, 0.6, bs),
    stress: summarize(sl, stress, scenario.recovery, ss),
  };
}

export function calibrateMean(probabilities: number[], target: number) {
  if (!probabilities.length || target < 0 || target > 1)
    throw new Error("Invalid calibration target.");
  if (target === 0 || target === 1)
    return {
      offset: target ? Infinity : -Infinity,
      probabilities: probabilities.map(() => target),
    };
  let lo = -40,
    hi = 40;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2,
      mean =
        probabilities.reduce((s, p) => s + sigmoid(logit(p) + m), 0) /
        probabilities.length;
    if (mean < target) lo = m;
    else hi = m;
  }
  const offset = (lo + hi) / 2;
  return {
    offset,
    probabilities: probabilities.map((p) => sigmoid(logit(p) + offset)),
  };
}

export function reviewSimulation(
  summary: LossSummary,
  paths: number,
  quality: { reconciles: boolean; duplicates: number; invalid: number },
) {
  const z = summary.se
    ? Math.abs(summary.mean - summary.expected) / summary.se
    : 0;
  const reconciliation = Math.max(
    0,
    summary.tranche.reduce((s, t) => s + t.meanLoss, 0) - summary.mean,
  );
  const checks = [
    {
      name: "Portfolio reconciliation",
      status:
        quality.reconciles && quality.duplicates === 0 && quality.invalid === 0
          ? "Pass"
          : "Fail",
      evidence: `Duplicates ${quality.duplicates}; invalid ${quality.invalid}; reconciles ${quality.reconciles}.`,
    },
    {
      name: "Expected loss convergence",
      status: z <= 4.5 ? "Pass" : "Warning",
      evidence: `Absolute difference ${Math.abs(summary.mean - summary.expected).toFixed(2)} USD; ${z.toFixed(2)} Monte Carlo standard errors.`,
    },
    {
      name: "Tranche allocation boundary",
      status: reconciliation < 0.01 ? "Pass" : "Fail",
      evidence: `Allocated mean loss exceeds portfolio mean by ${reconciliation.toFixed(2)} USD.`,
    },
    {
      name: "Extreme percentile support",
      status: paths * 0.001 >= 100 ? "Pass" : "Warning",
      evidence: `${(paths * 0.001).toFixed(1)} expected draws beyond p99.9; 100 is the reporting heuristic.`,
    },
  ];
  return checks;
}
