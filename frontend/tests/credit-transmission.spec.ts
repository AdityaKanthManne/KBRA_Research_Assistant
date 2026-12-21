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
  const otherIds = new Set(other.map(l=>l.loan_id));
  expect(a.filter(l=>otherIds.has(l.loan_id))).toHaveLength(0);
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
