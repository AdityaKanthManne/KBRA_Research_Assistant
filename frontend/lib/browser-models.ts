/** Browser-native numerical engine. No remote execution or credentials. */
import type { Company, Run, Scenario } from "./api";
export type Loan = {
  loan_id: string;
  baseline_date: string;
  outcome_end: string;
  target: number;
  ltv: number;
  dti: number;
  credit_score: number;
  loan_age: number;
  interest_rate: number;
};
export type DemoDataset = {
  version: string;
  companies: Company[];
  loans: Loan[];
  excluded: Record<string, number>;
  credit_reference: Run;
  forecast_reference: Run;
};
export type Result = Partial<Run> &
  Pick<Run, "metrics" | "target" | "limitations">;
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
const dot = (a: number[], b: number[]) =>
  a.reduce((s, v, i) => s + v * b[i], 0);
const sigmoid = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
function bound(
  v: unknown,
  min: number,
  max: number,
  name: string,
  integer = false,
): number {
  if (
    typeof v !== "number" ||
    !Number.isFinite(v) ||
    v < min ||
    v > max ||
    (integer && !Number.isInteger(v))
  )
    throw new Error(
      `${name} must be ${integer ? "an integer " : ""}between ${min} and ${max}.`,
    );
  return v;
}
function solve(a: number[][], b: number[]) {
  const n = b.length,
    m = a.map((r, i) => [...r, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++)
      if (Math.abs(m[i][k]) > Math.abs(m[p][k])) p = i;
    [m[k], m[p]] = [m[p], m[k]];
    if (Math.abs(m[k][k]) < 1e-12)
      throw new Error("The model matrix is singular. Increase regularization.");
    const pivot = m[k][k];
    for (let j = k; j <= n; j++) m[k][j] /= pivot;
    for (let i = 0; i < n; i++)
      if (i !== k) {
        const q = m[i][k];
        for (let j = k; j <= n; j++) m[i][j] -= q * m[k][j];
      }
  }
  return m.map((r) => r[n]);
}
function standardize(rows: number[][]) {
  const means = rows[0].map((_, j) => mean(rows.map((r) => r[j])));
  const scales = means.map(
    (m, j) => Math.sqrt(mean(rows.map((r) => (r[j] - m) ** 2))) || 1,
  );
  return {
    means,
    scales,
    transform: (r: number[]) => r.map((v, j) => (v - means[j]) / scales[j]),
  };
}
const definitions = {
  return_1: "close[t]/close[t-1]-1",
  momentum: "close / trailing mean - 1",
  volatility: "trailing daily return sample standard deviation",
};
export function browserForecast(
  data: DemoDataset,
  c: Record<string, unknown>,
): Result {
  const h = bound(c.horizon, 1, 60, "Horizon", true),
    lb = bound(c.lookback, 5, 120, "Lookback", true),
    alpha = bound(c.alpha, 0, 100, "Ridge penalty");
  if (!["ridge", "naive"].includes(String(c.model)))
    throw new Error("Unsupported forecast model.");
  const company = data.companies.find((v) => v.ticker === c.symbol);
  if (!company?.prices) throw new Error("Unknown demo company.");
  const rows = company.prices,
    close = rows.map((r) => r.close),
    returns = close.map((v, i) => (i ? v / close[i - 1] - 1 : 0));
  const features = close.map((v, i) => {
    if (i < lb) return [0, 0, 0];
    const r = returns.slice(i - lb + 1, i + 1),
      mu = mean(r);
    return [
      returns[i],
      v / mean(close.slice(i - lb + 1, i + 1)) - 1,
      Math.sqrt(r.reduce((s, x) => s + (x - mu) ** 2, 0) / (lb - 1)),
    ];
  });
  const origins = Array.from(
    { length: rows.length - h - lb },
    (_, i) => i + lb,
  );
  if (origins.length < 150)
    throw new Error("At least 150 usable origins required.");
  const boundary = origins[Math.floor(origins.length * 0.8)],
    train = origins.filter((i) => i + h < boundary),
    test = origins.filter((i) => i >= boundary).filter((_, i) => i % h === 0);
  const scaler = standardize(train.map((i) => features[i])),
    x = train.map((i) => scaler.transform(features[i])),
    y = train.map((i) => close[i + h] / close[i] - 1),
    intercept = mean(y);
  const matrix = Array.from({ length: 3 }, (_, j) =>
    Array.from(
      { length: 3 },
      (_, k) => x.reduce((s, r) => s + r[j] * r[k], 0) + (j === k ? alpha : 0),
    ),
  );
  const coef = solve(
    matrix,
    [0, 1, 2].map((j) =>
      x.reduce((s, r, i) => s + r[j] * (y[i] - intercept), 0),
    ),
  );
  const predict = (i: number) =>
    c.model === "naive"
      ? 0
      : intercept + dot(coef, scaler.transform(features[i]));
  const evaluation = test.map((i) => {
    const predicted = close[i] * (1 + predict(i)),
      actual = close[i + h];
    return {
      date: rows[i + h].date,
      actual,
      predicted,
      baseline: close[i],
      residual: actual - predicted,
    };
  });
  return {
    metrics: {
      mae_usd: mean(evaluation.map((r) => Math.abs(r.residual))),
      rmse_usd: Math.sqrt(mean(evaluation.map((r) => r.residual ** 2))),
      baseline_mae_usd: mean(
        evaluation.map((r) => Math.abs(r.actual - r.baseline)),
      ),
      directional_accuracy: mean(
        test.map((i) =>
          Number(
            Math.sign(predict(i)) === Math.sign(close[i + h] / close[i] - 1),
          ),
        ),
      ),
      holdout_observations: test.length,
    },
    forecast_price: close.at(-1)! * (1 + predict(close.length - 1)),
    coefficients:
      c.model === "ridge"
        ? Object.fromEntries(
            Object.keys(definitions).map((k, j) => [k, coef[j]]),
          )
        : {},
    evaluation,
    training_period: [rows[train[0]].date, rows[train.at(-1)! + h].date],
    holdout_period: [rows[test[0]].date, rows[test.at(-1)! + h].date],
    target: `${h}-trading-day simple price return`,
    leakage_checks: [
      "Chronological split",
      "Purged training label overlap",
      "Non-overlapping holdout targets",
      "Scaler fitted to training only",
    ],
    limitations: [
      "Single fixed chronological holdout; no hyperparameter tuning or walk-forward stability study.",
      "Synthetic prices do not establish investment performance.",
      "Browser-native ridge implementation; point forecasts have no prediction interval.",
    ],
  };
}
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function quantile(sorted: number[], p: number) {
  const index = (sorted.length - 1) * p,
    lo = Math.floor(index),
    fraction = index - lo;
  return sorted[lo] + fraction * ((sorted[lo + 1] ?? sorted[lo]) - sorted[lo]);
}
export function browserSimulation(c: Record<string, unknown>): Result {
  const initial = bound(c.initial, Number.MIN_VALUE, 1e7, "Initial price"),
    drift = bound(c.drift, -1, 1, "Drift"),
    vol = bound(c.volatility, 0, 2, "Volatility"),
    days = bound(c.days, 1, 252, "Days", true),
    paths = bound(c.paths, 100, 10000, "Paths", true),
    seed = bound(c.seed, 0, 2 ** 32 - 1, "Seed", true);
  const rng = random(seed),
    values = Array(paths).fill(initial) as number[],
    bands: NonNullable<Run["bands"]> = [];
  const record = (day: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    bands.push({
      day,
      p05: quantile(sorted, 0.05),
      p25: quantile(sorted, 0.25),
      median: quantile(sorted, 0.5),
      p75: quantile(sorted, 0.75),
      p95: quantile(sorted, 0.95),
    });
  };
  record(0);
  for (let day = 1; day <= days; day++) {
    for (let i = 0; i < paths; i++) {
      const z =
        Math.sqrt(-2 * Math.log(Math.max(rng(), Number.MIN_VALUE))) *
        Math.cos(2 * Math.PI * rng());
      values[i] *= Math.exp(
        (drift - 0.5 * vol ** 2) / 252 + (vol / Math.sqrt(252)) * z,
      );
    }
    record(day);
  }
  const last = bands.at(-1)!;
  return {
    metrics: {
      terminal_p05: last.p05,
      terminal_p25: last.p25,
      terminal_median: last.median,
      terminal_p75: last.p75,
      terminal_p95: last.p95,
      probability_below_initial:
        values.filter((v) => v < initial).length / paths,
    },
    bands,
    target: "Terminal price under geometric Brownian motion",
    limitations: [
      "Constant drift and volatility; no jumps or fat tails.",
      "Simulation percentiles are conditional model outcomes, not guarantees.",
      "Browser seed uses Mulberry32 + Box-Muller, not NumPy PCG64; exact paths differ from Python.",
    ],
  };
}
const creditFeatures = [
  "ltv",
  "dti",
  "credit_score",
  "loan_age",
  "interest_rate",
] as const;
export function fitCreditModel(data: DemoDataset, regularization: number) {
  const penalty = 1 / bound(regularization, 0.01, 100, "Logistic C");
  const train = data.loans.filter((r) => r.outcome_end < "2021-01-01"),
    test = data.loans.filter(
      (r) => r.baseline_date >= "2021-01-01" && r.baseline_date < "2024-01-01",
    );
  const scaler = standardize(train.map((r) => creditFeatures.map((k) => r[k]))),
    x = train.map((r) => [
      1,
      ...scaler.transform(creditFeatures.map((k) => r[k])),
    ]);
  let beta = [
      Math.log(
        mean(train.map((r) => r.target)) /
          (1 - mean(train.map((r) => r.target))),
      ),
      0,
      0,
      0,
      0,
      0,
    ],
    converged = false;
  for (let iteration = 0; iteration < 100; iteration++) {
    const gradient = beta.map((b, j) => (j ? penalty * b : 0)),
      hessian = Array.from({ length: 6 }, (_, j) =>
        Array.from({ length: 6 }, (_, k) => (j === k && j > 0 ? penalty : 0)),
      );
    x.forEach((row, i) => {
      const p = sigmoid(dot(beta, row)),
        w = p * (1 - p);
      for (let j = 0; j < 6; j++) {
        gradient[j] += (p - train[i].target) * row[j];
        for (let k = 0; k < 6; k++) hessian[j][k] += w * row[j] * row[k];
      }
    });
    const step = solve(hessian, gradient);
    beta = beta.map((b, j) => b - step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-9) {
      converged = true;
      break;
    }
  }
  if (!converged)
    throw new Error("Logistic fit did not converge; no research run saved.");
  return {
    beta,
    means: scaler.means,
    scales: scaler.scales,
    train,
    test,
    scaler,
  };
}
export function browserCredit(
  data: DemoDataset,
  c: Record<string, unknown>,
): Result {
  if (c.seed !== 42)
    throw new Error("The published synthetic loan snapshot has fixed seed 42.");
  const { beta, scaler, train, test } = fitCreditModel(
    data,
    Number(c.regularization),
  );
  const probabilities = test.map((r) =>
      sigmoid(
        dot(beta, [1, ...scaler.transform(creditFeatures.map((k) => r[k]))]),
      ),
    ),
    y = test.map((r) => r.target),
    positives = y.reduce((s, v) => s + v, 0),
    negatives = y.length - positives;
  const ranked = probabilities
    .map((p, i) => ({ p, y: y[i] }))
    .sort((a, b) => a.p - b.p);
  let rankSum = 0;
  for (let i = 0; i < ranked.length;) {
    let j = i + 1;
    while (j < ranked.length && ranked[j].p === ranked[i].p) j++;
    const rank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (ranked[k].y) rankSum += rank;
    i = j;
  }
  const cuts = Array.from({ length: 7 }, (_, i) =>
    quantile(
      ranked.map((r) => r.p),
      (i + 1) / 8,
    ),
  );
  const groups = Array.from(
    { length: 8 },
    () => [] as { p: number; y: number }[],
  );
  ranked.forEach((r) => {
    const bin = cuts.findIndex((cut) => r.p <= cut);
    groups[bin < 0 ? 7 : bin].push(r);
  });
  const tp = y.reduce(
      (s, v, i) => s + Number(v === 1 && probabilities[i] >= 0.5),
      0,
    ),
    predicted = probabilities.filter((p) => p >= 0.5).length;
  return {
    metrics: {
      roc_auc:
        (rankSum - (positives * (positives + 1)) / 2) / (positives * negatives),
      precision_at_0_5: predicted ? tp / predicted : 0,
      recall_at_0_5: tp / positives,
      brier_score: mean(probabilities.map((p, i) => (p - y[i]) ** 2)),
      mean_event_probability: mean(probabilities),
      observed_event_rate: mean(y),
      training_loans: train.length,
      evaluation_loans: test.length,
    },
    coefficients: Object.fromEntries(
      creditFeatures.map((k, i) => [k, beta[i + 1]]),
    ),
    calibration: groups
      .filter((g) => g.length)
      .map((g) => ({
        predicted: mean(g.map((r) => r.p)),
        observed: mean(g.map((r) => r.y)),
      })),
    excluded: data.excluded,
    training_period: [
      train.map((r) => r.baseline_date).sort()[0],
      train
        .map((r) => r.baseline_date)
        .sort()
        .at(-1)!,
    ],
    holdout_period: [
      test.map((r) => r.baseline_date).sort()[0],
      test
        .map((r) => r.baseline_date)
        .sort()
        .at(-1)!,
    ],
    cohorts: ["2021", "2022", "2023"].map((year) => {
      const rows = test.filter((r) => r.baseline_date.startsWith(year));
      return {
        year,
        loans: rows.length,
        observed_event_rate: mean(rows.map((r) => r.target)),
      };
    }),
    target: "First 90+ days delinquency within 12 months of a current baseline",
    leakage_checks: [
      "One baseline per unique loan",
      "Training outcomes end before evaluation begins",
      "Disjoint loans",
      "Baseline features only",
      "Training-only scaling",
    ],
    limitations: [
      "Entirely synthetic loans; performance is not evidence of real-world predictive power.",
      "Labels and prepayment/incomplete-follow-up exclusions are prepared from monthly histories at build time.",
      "Browser Newton logistic solver uses standardized baseline features and L2 penalty 1/C; intercept is unpenalized.",
      "Prepayment censoring may introduce selection bias. Delinquency is not default.",
      "Published loan snapshot uses fixed seed 42; browser data are public.",
    ],
  };
}
export function browserStress(c: Record<string, unknown>): Result {
  if (
    !Array.isArray(c.scenarios) ||
    c.scenarios.length < 1 ||
    c.scenarios.length > 10
  )
    throw new Error("Provide 1–10 scenarios.");
  const seen = new Set<string>();
  const scenarios = (c.scenarios as Scenario[]).map((s) => {
    const name = typeof s.name === "string" ? s.name.trim() : "";
    if (!name || name.length > 60 || seen.has(name.toLowerCase()))
      throw new Error(
        "Scenario names must be nonempty and unique (60 characters maximum).",
      );
    seen.add(name.toLowerCase());
    const pd = bound(s.pd, 0, 1, "PD"),
      lgd = bound(s.lgd, 0, 1, "LGD"),
      ead = bound(s.ead, 0, 1e12, "EAD");
    return { name, pd, lgd, ead, expected_loss: pd * lgd * ead };
  });
  return {
    scenarios,
    metrics: Object.fromEntries(
      scenarios.map((s) => [`${s.name} expected loss USD`, s.expected_loss]),
    ),
    target: "12-month expected loss under assumed PD, LGD and EAD",
    limitations: [
      "Illustrative, user-assumed default probabilities; separate from modeled delinquency.",
      "Constant exposure and severity; no discounting, correlation or recovery timing.",
    ],
  };
}
export function compute(
  model: string,
  data: DemoDataset,
  config: Record<string, unknown>,
): Result {
  if (model === "logistic_regression") return browserCredit(data, config);
  if (model === "gbm") return browserSimulation(config);
  if (model === "expected_loss") return browserStress(config);
  return browserForecast(data, config);
}
