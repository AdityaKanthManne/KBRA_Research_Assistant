import { test, expect } from "@playwright/test";
import { mortgageLabel } from "../lib/mortgage-labels";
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

test("historical evidence opens in analyst order", async ({ page }) => {
  await page.goto(process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:4173/KBRA_Research_Assistant/");
  await expect(page.getByRole("heading", { name: "Do macro signals improve mortgage delinquency forecasts?" })).toBeVisible();
  await page.getByRole("tab", { name: "Data & sources", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Source data and preparation" })).toBeVisible();
  await page.getByRole("tab", { name: "Model evaluation", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Held-out forecast performance" })).toBeVisible();
  expect(mortgageLabel("loan_to_value")).toBe("Loan-to-value ratio (LTV)");
});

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
    "Gradient boosting",
    "Exponential survival",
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
import {
  parseMortgageCsv,
  splitHistoricalMortgage,
} from "../lib/mortgage-import";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";

test("historical import validates outcome windows and purges overlapping labels", () => {
  const loans = generateMortgage({
    ...DEFAULT_MORTGAGE,
    count: 400,
    balance: 80000000,
  });
  const date = (month: number) =>
    new Date(Date.UTC(1980, month, 1)).toISOString().slice(0, 10);
  const rows = loans.map((l, i) => ({
    ...l,
    origination_date: date(i),
    observation_date: date(i),
    outcome_end: date(i + 12),
    default_date: l.default_flag ? date(i + 1) : null,
  }));
  const keys = Object.keys(rows[0]) as (keyof (typeof rows)[number])[];
  const csv = [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => r[k] ?? "").join(",")),
  ].join("\n");
  const parsed = parseMortgageCsv(csv);
  const split = splitHistoricalMortgage(parsed);
  expect(split.excluded).toBeGreaterThan(0);
  expect(split.train.length).toBeGreaterThan(100);
  expect(() =>
    parseMortgageCsv(csv.replace("1981-01-01", "1980-01-02")),
  ).toThrow();
});

test("flagship research workflow", async ({ page }) => {
  test.setTimeout(120000);
  await page.goto(prefix + "/");
  const lab = page.getByRole("region", {
    name: "Mortgage research laboratory",
  });
  await lab.getByRole("button", { name: "Launch mortgage research" }).click();
  await expect(lab.getByText("Stress expected loss")).toBeVisible({
    timeout: 90000,
  });
  await page.getByRole("tab", { name: "Data & sources", exact: true }).click();
  await expect(lab.getByText("2,500", { exact: true })).toBeVisible();
  const balanceCard = lab.locator(".studio-metrics > div").filter({ hasText: "Balance" }).first();
  await expect(balanceCard).toBeVisible();
  expect(await balanceCard.evaluate((card) => {
    const value = card.querySelector("dd")!;
    const range = document.createRange();
    range.selectNodeContents(value);
    const bounds = card.getBoundingClientRect();
    return Array.from(range.getClientRects()).every((rect) => rect.right <= bounds.right && rect.left >= bounds.left);
  })).toBe(true);
  await page
    .getByRole("tab", { name: "Model evaluation", exact: true })
    .click();
  await expect(lab.getByText("Credit model comparison")).toBeVisible();
  await lab
    .getByRole("button", { name: "Use validation-selected threshold" })
    .click();
  await page
    .getByRole("tab", { name: "Stress simulation", exact: true })
    .click();
  await lab.getByLabel("Draws").selectOption("50000");
  await lab.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(
    lab.getByRole("button", { name: "Resume", exact: true }),
  ).toBeVisible();
  await lab.getByRole("button", { name: "Resume", exact: true }).click();
  await lab.getByRole("button", { name: "Cancel simulation" }).click();
  await lab.getByLabel("Draws").selectOption("100");
  await lab
    .getByRole("button", { name: "Run simulation", exact: true })
    .click();
  await expect(lab.getByText(/100 draws per scenario/)).toBeVisible({
    timeout: 30000,
  });
  await lab.getByLabel("Visualization").selectOption("Convergence");
  await lab.getByRole("button", { name: "Step forward" }).click();
  await lab.getByRole("button", { name: "Play retained outcomes" }).click();
  await lab.getByRole("button", { name: "Pause playback" }).click();
  await page
    .getByRole("tab", { name: "Cash flow waterfall", exact: true })
    .click();
  await lab.getByRole("button", { name: "Project monthly cash flows" }).click();
  await expect(lab.getByText(/Payment priorities/)).toBeVisible({
    timeout: 60000,
  });
  await lab.getByLabel("Stress variable").selectOption("Portfolio loss");
  await lab.getByRole("button", { name: "Run reverse stress test" }).click();
  await expect(lab.getByText(/Grid-checked bisection/)).toBeVisible({
    timeout: 30000,
  });
  await page
    .getByRole("tab", { name: "Validation checks", exact: true })
    .click();
  await expect(lab.getByText(/Cash conservation/)).toBeVisible();
  await lab.getByRole("button", { name: "Run independent checks" }).click();
  await expect(
    lab.getByText(/014 · Pass · Python\/browser parity/),
  ).toBeVisible({ timeout: 30000 });
  await expect(lab.getByText(/008 · Pass · Cash conservation/)).toBeVisible();
  await page
    .getByRole("tab", { name: "Experiment history", exact: true })
    .click();
  await lab.getByRole("button", { name: "Save active experiment" }).click();
  await expect(lab.getByRole("button", { name: "Reproduce" })).toBeVisible();
  await page
    .getByRole("tab", { name: "Research reports", exact: true })
    .click();
  const download = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download research PDF" }).click();
  expect((await download).suggestedFilename()).toBe(
    "mortgage-credit-research.pdf",
  );
});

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
