import { test, expect } from "@playwright/test";
import {
  DEFAULT_MORTGAGE,
  generateMortgage,
  inspectMortgage,
} from "../lib/mortgage-data";
import {
  DEFAULT_MODEL,
  fitMortgageModels,
  modelDiagnostics,
  chooseThreshold,
} from "../lib/mortgage-models";

test("synthetic mortgage quality and deterministic cohorts", () => {
  const a = generateMortgage(),
    b = generateMortgage();
  expect(a).toEqual(b);
  const q = inspectMortgage(a, 500000000);
  expect(q).toMatchObject({
    count: 2500,
    balance: 500000000,
    reconciles: true,
    duplicates: 0,
    missing: 0,
    invalid: 0,
  });
  expect(
    a.every(
      (l) =>
        Math.abs(
          (l.current_balance / l.property_value) * 100 - l.loan_to_value,
        ) < 0.01,
    ),
  ).toBe(true);
  const other = generateMortgage({ ...DEFAULT_MORTGAGE, seed: 43 });
  const otherIds = new Set(other.map((l) => l.loan_id));
  expect(a.filter((l) => otherIds.has(l.loan_id))).toHaveLength(0);
});

test("models share held out observations and threshold uses validation", () => {
  const cohort = generateMortgage({
    ...DEFAULT_MORTGAGE,
    count: 700,
    seed: 43,
    balance: 140000000,
  });
  const models = fitMortgageModels(
    cohort.slice(0, 420),
    cohort.slice(420, 560),
    cohort.slice(560),
    cohort.slice(0, 20),
    { ...DEFAULT_MODEL, trees: 3, depth: 2 },
  );
  expect(models.map((m) => m.name)).toEqual([
    "Logistic",
    "Decision tree",
    "Random forest",
    "Probit",
  ]);
  for (const m of models) {
    expect(m.test.map((r) => r.id)).toEqual(models[0].test.map((r) => r.id));
    expect(m.portfolio.every((p) => p >= 0 && p <= 1)).toBe(true);
    expect(Number.isFinite(modelDiagnostics(m.test).logLoss)).toBe(true);
    expect(
      chooseThreshold(m.validation, 5, 1, 30).workload,
    ).toBeLessThanOrEqual(30);
  }
});

import {
  allocateLoss,
  DEFAULT_TRANCHES,
  expectedLoss,
  simulateCredit,
  SCENARIOS,
  stressProbabilities,
  calibrateMean,
} from "../lib/credit-transmission";
import {
  DEFAULT_DEAL,
  projectDeal,
  reverseSearch,
} from "../lib/structured-deal";
import fixtures from "../../research/datasets/credit-fixtures.json";

test("shared Python and browser financial fixtures", () => {
  for (const c of fixtures.expectedLoss)
    expect(expectedLoss(c.pd, c.lgd, c.ead)).toBeCloseTo(c.expected, 5);
  for (const c of fixtures.tranches)
    expect(allocateLoss(c.loss).map((t) => t.loss)).toEqual(c.expected);
});

test("scenario propagation, common draws and cash conservation", () => {
  const loans = generateMortgage({
    ...DEFAULT_MORTGAGE,
    count: 100,
    balance: 500000000,
  });
  const base = calibrateMean(
    loans.map(() => 0.03),
    0.03,
  ).probabilities;
  const stress = stressProbabilities(base, SCENARIOS.Severe);
  expect(stress.every((p, i) => p > base[i])).toBe(true);
  const input = {
    loans,
    base,
    stress,
    scenario: SCENARIOS.Severe,
    paths: 100,
    seed: 42,
  };
  const a = simulateCredit(input),
    b = simulateCredit(input);
  expect(a.base.losses).toEqual(b.base.losses);
  expect(a.stress.losses).toEqual(b.stress.losses);
  expect(a.stress.mean).toBeGreaterThan(a.base.mean);
  const rows = projectDeal(loans, stress, 0.4, DEFAULT_DEAL);
  expect(Math.max(...rows.map((r) => Math.abs(r.reconciliation)))).toBeLessThan(
    0.001,
  );
  expect(rows.every((r) => r.balances.every((v) => v >= 0))).toBe(true);
  expect(reverseSearch((x) => x * x, 0, 10, 25).value).toBeCloseTo(5);
  expect(reverseSearch((x) => Math.sin(x), 0, 6, 0.8).method).toContain("Grid");
});
