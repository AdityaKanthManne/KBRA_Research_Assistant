import {
  FEATURES,
  loanFeatures,
  randomStream,
  sigmoid,
  type MortgageLoan,
} from "./mortgage-data";
import { diagnostics } from "./historical-credit";

export type ModelName =
  | "Logistic"
  | "Decision tree"
  | "Random forest"
  | "Probit"
  | "Gradient boosting"
  | "Exponential survival";
export type Prediction = {
  id: string;
  target: number;
  probability: number;
  segment: string;
};
export type ModelResult = {
  name: ModelName;
  validation: Prediction[];
  test: Prediction[];
  portfolio: number[];
  trainMs: number;
  predictMs: number;
  complexity: number;
  importance: number[];
  coefficients?: number[];
  standardErrors?: number[];
  means?: number[];
  scales?: number[];
  iterations?: number;
  converged?: boolean;
};
export type ModelOptions = {
  penalty: number;
  depth: number;
  trees: number;
  seed: number;
};
export const DEFAULT_MODEL: ModelOptions = {
  penalty: 1,
  depth: 4,
  trees: 25,
  seed: 42,
};
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
function solve(a: number[][], b: number[]) {
  const n = b.length,
    m = a.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(m[j][i]) > Math.abs(m[p][i])) p = j;
    if (Math.abs(m[p][i]) < 1e-12)
      throw new Error("Singular information matrix.");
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
function fitLogistic(train: MortgageLoan[], penalty: number, probit = false) {
  const raw = train.map(loanFeatures),
    means = FEATURES.map((_, j) => avg(raw.map((r) => r[j])));
  const scales = means.map(
    (m, j) => Math.sqrt(avg(raw.map((r) => (r[j] - m) ** 2))) || 1,
  );
  const x = raw.map((r) => [1, ...r.map((v, j) => (v - means[j]) / scales[j])]);
  // Abramowitz-Stegun approximation to the normal CDF for probit.
  const phi = (z: number) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const p =
      1 -
      (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) *
        t *
        (0.31938153 +
          t *
            (-0.356563782 +
              t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return Math.max(1e-9, Math.min(1 - 1e-9, z >= 0 ? p : 1 - p));
  };
  let beta = Array(6).fill(0) as number[],
    iterations = 0,
    converged = false,
    information: number[][] = [];
  for (iterations = 1; iterations <= 100; iterations++) {
    const g = beta.map((v, j) => (j ? penalty * v : 0));
    const h = beta.map((_, j) =>
      beta.map((_, k) => (j === k && j > 0 ? penalty : 0)),
    );
    for (let i = 0; i < x.length; i++) {
      const r = x[i],
        z = r.reduce((s, v, j) => s + v * beta[j], 0);
      const p = probit ? phi(z) : sigmoid(z);
      const derivative = probit
        ? Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)
        : p * (1 - p);
      const variance = Math.max(1e-12, p * (1 - p));
      const gradient = ((p - train[i].default_flag) * derivative) / variance;
      const weight = (derivative * derivative) / variance;
      for (let j = 0; j < 6; j++) {
        g[j] += gradient * r[j];
        for (let k = 0; k < 6; k++) h[j][k] += weight * r[j] * r[k];
      }
    }
    const step = solve(h, g),
      factor = Math.max(1, ...step.map((v) => Math.abs(v) / 1.5));
    information = h;
    beta = beta.map((v, j) => v - step[j] / factor);
    if (Math.max(...step.map(Math.abs)) < 1e-7) {
      converged = true;
      break;
    }
  }
  const predict = (l: MortgageLoan) => {
    const z =
      beta[0] +
      loanFeatures(l).reduce(
        (s, v, j) => s + (beta[j + 1] * (v - means[j])) / scales[j],
        0,
      );
    return probit ? phi(z) : sigmoid(z);
  };
  return {
    predict,
    coefficients: beta,
    standardErrors: beta.map((_, j) =>
      Math.sqrt(
        Math.max(
          0,
          solve(
            information,
            beta.map((_, k) => +(j === k)),
          )[j],
        ),
      ),
    ),
    means,
    scales,
    iterations,
    converged,
    importance: beta.slice(1).map(Math.abs),
    complexity: 6,
  };
}
type Tree = {
  p: number;
  feature?: number;
  cut?: number;
  left?: Tree;
  right?: Tree;
};
function fitTree(
  rows: MortgageLoan[],
  depth: number,
  random: ReturnType<typeof randomStream>,
  randomFeatures: boolean,
  importance: number[],
) {
  let nodes = 0;
  const build = (data: MortgageLoan[], level: number): Tree => {
    nodes++;
    const p =
      (data.reduce((s, r) => s + r.default_flag, 0) + 1) / (data.length + 2);
    if (level >= depth || data.length < 100 || p < 0.001 || p > 0.999)
      return { p };
    const features = Array.from({ length: 5 }, (_, i) => i);
    if (randomFeatures)
      for (let i = features.length - 1; i > 0; i--) {
        const j = Math.floor(random.uniform() * (i + 1));
        [features[i], features[j]] = [features[j], features[i]];
      }
    const chosen = randomFeatures ? features.slice(0, 2) : features;
    const impurity = (n: number, y: number) => (n ? (2 * y * (n - y)) / n : 0);
    const positives = data.reduce((s, r) => s + r.default_flag, 0),
      parent = impurity(data.length, positives);
    let best = 0,
      feature = -1,
      cut = 0;
    for (const j of chosen) {
      const sorted = [...data].sort((a, b) => a[FEATURES[j]] - b[FEATURES[j]]);
      let y = 0;
      for (let i = 0; i < sorted.length - 1; i++) {
        y += sorted[i].default_flag;
        if (
          i < 39 ||
          sorted.length - i - 1 < 40 ||
          i % Math.max(1, Math.floor(sorted.length / 24)) !== 0 ||
          sorted[i][FEATURES[j]] === sorted[i + 1][FEATURES[j]]
        )
          continue;
        const gain =
          parent -
          impurity(i + 1, y) -
          impurity(sorted.length - i - 1, positives - y);
        if (gain > best) {
          best = gain;
          feature = j;
          cut = (sorted[i][FEATURES[j]] + sorted[i + 1][FEATURES[j]]) / 2;
        }
      }
    }
    if (feature < 0) return { p };
    importance[feature] += best;
    const left = data.filter((r) => r[FEATURES[feature]] <= cut),
      right = data.filter((r) => r[FEATURES[feature]] > cut);
    return {
      p,
      feature,
      cut,
      left: build(left, level + 1),
      right: build(right, level + 1),
    };
  };
  const tree = build(rows, 0);
  const predict = (l: MortgageLoan) => {
    let t = tree;
    while (t.feature !== undefined)
      t = l[FEATURES[t.feature]] <= t.cut! ? t.left! : t.right!;
    return t.p;
  };
  return { predict, nodes };
}
// Newton boosting with shallow regression trees on Bernoulli log loss.
function fitSurvival(train: MortgageLoan[], penalty: number) {
  const raw = train.map(loanFeatures);
  const means = FEATURES.map((_, j) => avg(raw.map((r) => r[j])));
  const scales = means.map(
    (m, j) => Math.sqrt(avg(raw.map((r) => (r[j] - m) ** 2))) || 1,
  );
  const x = raw.map((r) => [1, ...r.map((v, j) => (v - means[j]) / scales[j])]);
  // Right censor nondefaults at 12 months. Event exposure is measured in months.
  const exposure = train.map((l) =>
    l.default_flag && l.default_date
      ? Math.max(
          1 / 30.4375,
          Math.min(
            12,
            (Date.parse(l.default_date) - Date.parse(l.observation_date)) /
              86400000 /
              30.4375,
          ),
        )
      : 12,
  );
  const events = train.reduce((s, l) => s + l.default_flag, 0);
  let beta = [
    Math.log((events + 0.5) / (exposure.reduce((a, b) => a + b, 0) + 1)),
    0,
    0,
    0,
    0,
    0,
  ];
  let information: number[][] = [],
    iterations = 0,
    converged = false;
  for (iterations = 1; iterations <= 100; iterations++) {
    const g = beta.map((v, j) => (j ? penalty * v : 0));
    const h = beta.map((_, j) =>
      beta.map((_, k) => (j === k && j > 0 ? penalty : 0)),
    );
    x.forEach((r, i) => {
      const z = r.reduce((s, v, j) => s + v * beta[j], 0);
      const mu = exposure[i] * Math.exp(Math.min(20, z));
      for (let j = 0; j < 6; j++) {
        g[j] += (mu - train[i].default_flag) * r[j];
        for (let k = 0; k < 6; k++) h[j][k] += mu * r[j] * r[k];
      }
    });
    const step = solve(h, g),
      factor = Math.max(1, ...step.map((v) => Math.abs(v) / 1.5));
    information = h;
    beta = beta.map((v, j) => v - step[j] / factor);
    if (Math.max(...step.map(Math.abs)) < 1e-7) {
      converged = true;
      break;
    }
  }
  return {
    coefficients: beta,
    means,
    scales,
    iterations,
    converged,
    standardErrors: beta.map((_, j) =>
      Math.sqrt(
        Math.max(
          0,
          solve(
            information,
            beta.map((_, k) => +(j === k)),
          )[j],
        ),
      ),
    ),
    predict: (l: MortgageLoan) => {
      const z =
        beta[0] +
        loanFeatures(l).reduce(
          (s, v, j) => s + (beta[j + 1] * (v - means[j])) / scales[j],
          0,
        );
      return -Math.expm1(-12 * Math.exp(Math.min(20, z)));
    },
  };
}
function fitBoosting(train: MortgageLoan[], importance: number[]) {
  const initial = Math.log(
    (train.reduce((s, l) => s + l.default_flag, 0) + 0.5) /
      (train.length - train.reduce((s, l) => s + l.default_flag, 0) + 0.5),
  );
  const scores = new Float64Array(train.length).fill(initial);
  type Node = {
    value: number;
    feature?: number;
    cut?: number;
    left?: Node;
    right?: Node;
  };
  const trees: Node[] = [];
  let nodes = 0;
  for (let iteration = 0; iteration < 40; iteration++) {
    const probabilities = Array.from(scores, sigmoid);
    const residual = train.map((l, i) => l.default_flag - probabilities[i]);
    const build = (indices: number[], depth: number): Node => {
      nodes++;
      const sum = indices.reduce((s, i) => s + residual[i], 0);
      const variance = indices.reduce(
        (s, i) => s + probabilities[i] * (1 - probabilities[i]),
        0,
      );
      const value = Math.max(-2, Math.min(2, sum / Math.max(1, variance)));
      if (depth === 2 || indices.length < 160) return { value };
      let best = 0,
        feature = -1,
        cut = 0;
      const parent = (sum * sum) / indices.length;
      for (let f = 0; f < FEATURES.length; f++) {
        const sorted = [...indices].sort(
          (a, b) => train[a][FEATURES[f]] - train[b][FEATURES[f]],
        );
        let left = 0;
        for (let j = 0; j < sorted.length - 1; j++) {
          left += residual[sorted[j]];
          if (
            j < 39 ||
            sorted.length - j - 1 < 40 ||
            j % Math.max(1, Math.floor(sorted.length / 12)) !== 0
          )
            continue;
          const a = train[sorted[j]][FEATURES[f]],
            b = train[sorted[j + 1]][FEATURES[f]];
          if (a === b) continue;
          const gain =
            (left * left) / (j + 1) +
            (sum - left) ** 2 / (sorted.length - j - 1) -
            parent;
          if (gain > best) {
            best = gain;
            feature = f;
            cut = (a + b) / 2;
          }
        }
      }
      if (feature < 0) return { value };
      importance[feature] += best;
      return {
        value,
        feature,
        cut,
        left: build(
          indices.filter((i) => train[i][FEATURES[feature]] <= cut),
          depth + 1,
        ),
        right: build(
          indices.filter((i) => train[i][FEATURES[feature]] > cut),
          depth + 1,
        ),
      };
    };
    const tree = build(
      train.map((_, i) => i),
      0,
    );
    const predict = (l: MortgageLoan) => {
      let n = tree;
      while (n.feature !== undefined)
        n = l[FEATURES[n.feature]] <= n.cut! ? n.left! : n.right!;
      return n.value;
    };
    train.forEach((l, i) => {
      scores[i] += 0.1 * predict(l);
    });
    trees.push(tree);
  }
  return {
    nodes,
    predict: (l: MortgageLoan) => {
      let score = initial;
      for (let n of trees) {
        while (n.feature !== undefined)
          n = l[FEATURES[n.feature]] <= n.cut! ? n.left! : n.right!;
        score += 0.1 * n.value;
      }
      return sigmoid(score);
    },
  };
}
export function fitMortgageModels(
  train: MortgageLoan[],
  validation: MortgageLoan[],
  test: MortgageLoan[],
  portfolio: MortgageLoan[],
  options: ModelOptions,
  onStage?: (s: string) => void,
): ModelResult[] {
  const o = options;
  if (
    train.length < 100 ||
    validation.length < 20 ||
    test.length < 20 ||
    o.penalty <= 0 ||
    o.depth < 1 ||
    o.depth > 8 ||
    o.trees < 1 ||
    o.trees > 100
  )
    throw new Error("Invalid model training configuration.");
  const result: ModelResult[] = [];
  for (const name of [
    "Logistic",
    "Decision tree",
    "Random forest",
    "Probit",
    "Gradient boosting",
    "Exponential survival",
  ] as const) {
    onStage?.("Training " + name);
    const start = performance.now(),
      rng = randomStream(o.seed);
    let predict: (l: MortgageLoan) => number,
      complexity = 0,
      importance = Array(5).fill(0) as number[];
    let extra: Partial<ModelResult> = {};
    if (name === "Logistic" || name === "Probit") {
      const fit = fitLogistic(train, o.penalty, name === "Probit");
      predict = fit.predict;
      complexity = fit.complexity;
      importance = fit.importance;
      extra = {
        coefficients: fit.coefficients,
        standardErrors: fit.standardErrors,
        means: fit.means,
        scales: fit.scales,
        iterations: fit.iterations,
        converged: fit.converged,
      };
    } else if (name === "Exponential survival") {
      const fit = fitSurvival(train, o.penalty);
      predict = fit.predict;
      complexity = 6;
      importance = fit.coefficients.slice(1).map(Math.abs);
      extra = {
        coefficients: fit.coefficients,
        standardErrors: fit.standardErrors,
        means: fit.means,
        scales: fit.scales,
        iterations: fit.iterations,
        converged: fit.converged,
      };
    } else if (name === "Decision tree") {
      const tree = fitTree(train, o.depth, rng, false, importance);
      predict = tree.predict;
      complexity = tree.nodes;
    } else if (name === "Gradient boosting") {
      const fit = fitBoosting(train, importance);
      predict = fit.predict;
      complexity = fit.nodes;
    } else {
      const trees = Array.from({ length: o.trees }, () => {
        const sample = Array.from(
          { length: train.length },
          () => train[Math.floor(rng.uniform() * train.length)],
        );
        return fitTree(sample, o.depth, rng, true, importance);
      });
      predict = (l) =>
        trees.reduce((s, t) => s + t.predict(l), 0) / trees.length;
      complexity = trees.reduce((s, t) => s + t.nodes, 0);
    }
    const trainMs = performance.now() - start;
    const predictStart = performance.now();
    const predictRows = (rows: MortgageLoan[]) =>
      rows.map((l) => ({
        id: l.loan_id,
        target: l.default_flag,
        probability: predict(l),
        segment: l.loan_to_value > 90 ? "LTV > 90%" : "LTV ≤ 90%",
      }));
    const v = predictRows(validation),
      t = predictRows(test),
      p = portfolio.map(predict);
    const total = importance.reduce((s, v) => s + v, 0);
    result.push({
      name,
      validation: v,
      test: t,
      portfolio: p,
      trainMs,
      predictMs: performance.now() - predictStart,
      complexity,
      importance: total ? importance.map((v) => v / total) : importance,
      ...extra,
    });
  }
  return result;
}
export function modelDiagnostics(
  rows: Prediction[],
  threshold = 0.5,
  fnCost = 5,
  fpCost = 1,
) {
  const d = diagnostics(rows);
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0,
    logLoss = 0;
  for (const r of rows) {
    if (r.probability >= threshold) {
      if (r.target) tp++;
      else fp++;
    } else {
      if (r.target) fn++;
      else tn++;
    }
    const p = Math.max(1e-12, Math.min(1 - 1e-12, r.probability));
    logLoss -= r.target * Math.log(p) + (1 - r.target) * Math.log1p(-p);
  }
  const precision = tp + fp ? tp / (tp + fp) : 0,
    recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    ...d,
    tp,
    tn,
    fp,
    fn,
    precision,
    recall,
    accuracy: (tp + tn) / rows.length,
    f1:
      precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    cost: fnCost * fn + fpCost * fp,
    logLoss: logLoss / rows.length,
  };
}
export function chooseThreshold(
  rows: Prediction[],
  fnCost: number,
  fpCost: number,
  capacity: number,
) {
  let best = { threshold: 1.000001, cost: Infinity, workload: 0 };
  for (let i = 0; i <= 100; i++) {
    const threshold = i / 100;
    let fn = 0,
      fp = 0,
      workload = 0;
    for (const r of rows) {
      if (r.probability >= threshold) {
        workload++;
        if (!r.target) fp++;
      } else if (r.target) fn++;
    }
    const cost = fnCost * fn + fpCost * fp;
    if (workload <= capacity && cost < best.cost)
      best = { threshold, cost, workload };
  }
  if (!Number.isFinite(best.cost)) {
    const d = modelDiagnostics(rows, 1.000001, fnCost, fpCost);
    return { threshold: 1.000001, cost: d.cost, workload: 0 };
  }
  return best;
}
