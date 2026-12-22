import fixtures from "../../research/datasets/credit-fixtures.json";
import {
  expectedLoss,
  allocateLoss,
  simulateCredit,
  SCENARIOS,
  stressProbabilities,
  calibrateMean,
} from "./credit-transmission";
import {
  DEFAULT_MORTGAGE,
  FEATURES,
  generateMortgage,
  loanFeatures,
} from "./mortgage-data";
import { splitHistoricalMortgage } from "./mortgage-import";
import type { MortgageLoan } from "./mortgage-data";
import type { TrainedSession, RunResult } from "./research-session";
import { DEFAULT_DEAL, projectDeal, type DealMonth } from "./structured-deal";
export type ValidationResult = {
  id: string;
  name: string;
  status: "Pass" | "Warning" | "Fail";
  evidence: string;
};
self.onmessage = (
  e: MessageEvent<{
    session: TrainedSession;
    run: RunResult;
    rows: DealMonth[] | null;
    imported: MortgageLoan[] | null;
  }>,
) => {
  const { session: t, run: r, rows, imported } = e.data;
  const checks: ValidationResult[] = [];
  const check = (id: string, name: string, ok: boolean, evidence: string) =>
    checks.push({ id, name, status: ok ? "Pass" : "Fail", evidence });
  const warn = (id: string, name: string, evidence: string) =>
    checks.push({ id, name, status: "Warning", evidence });
  try {
    check(
      "001",
      "Expected loss",
      Math.abs(expectedLoss(0.03, 0.4, 500e6) - 6e6) < 1e-6,
      "3% × 40% × $500M = $6M.",
    );
    check("002", "Zero defaults", expectedLoss(0, 0.4, 500e6) === 0, "PD = 0.");
    check(
      "003",
      "Full default",
      expectedLoss(1, 0.4, 500e6) === 200e6,
      "PD = 1, LGD = 40%.",
    );
    check("004", "Zero LGD", expectedLoss(0.03, 0, 500e6) === 0, "LGD = 0.");
    check(
      "005",
      "Tranche allocation",
      fixtures.tranches.every((c) =>
        allocateLoss(c.loss).every(
          (v, i) => Math.abs(v.loss - c.expected[i]) < 0.01,
        ),
      ),
      `${fixtures.tranches.length} shared Python/browser fixtures.`,
    );
    const c = fixtures.classification,
      p = c.tp / (c.tp + c.fp),
      rec = c.tp / (c.tp + c.fn),
      f1 = (2 * p * rec) / (p + rec);
    check(
      "006",
      "Classification fixture",
      c.fn * c.fnCost + c.fp * c.fpCost === c.cost &&
        Math.abs(f1 - 6 / 53) < 1e-12,
      `Accuracy ${(((c.tp + c.tn) / (c.tp + c.tn + c.fp + c.fn)) * 100).toFixed(2)}%; F1 ${f1.toFixed(4)}; cost ${c.cost}.`,
    );
    const loans = t.portfolio.slice(0, 25),
      base = r.probabilities.slice(0, 25),
      stress = r.stressedProbabilities.slice(0, 25);
    const input = {
      loans,
      base,
      stress,
      scenario: r.scenario,
      paths: 100,
      seed: r.seed,
    };
    const a = simulateCredit(input),
      b = simulateCredit(input);
    check(
      "007",
      "Seed replay",
      a.base.losses.every((v, i) => v === b.base.losses[i]) &&
        a.stress.losses.every((v, i) => v === b.stress.losses[i]),
      "Two 100-draw runs on the same 25 loans and seed.",
    );
    if (rows)
      check(
        "008",
        "Cash conservation",
        rows.every((x) => Math.abs(x.reconciliation) < 0.01),
        `Maximum absolute residual ${Math.max(...rows.map((x) => Math.abs(x.reconciliation))).toFixed(6)} USD.`,
      );
    else
      warn(
        "008",
        "Cash conservation",
        "Run the monthly projection to check cash sources and uses.",
      );
    check(
      "009",
      "Financial boundaries",
      r.stressedProbabilities.every((p) => p >= 0 && p <= 1) &&
        (!rows ||
          rows.every(
            (x) =>
              x.balances.every((b) => b >= -1e-7) &&
              x.reserve >= -1e-7 &&
              x.recoveries >= 0,
          )),
      "Probability bounds and nonnegative projected balances.",
    );
    const z = r.stress.se
      ? Math.abs(r.stress.mean - r.stress.expected) / r.stress.se
      : 0;
    check(
      "010",
      "Monte Carlo convergence",
      z <= 4.5,
      `${z.toFixed(2)} standard errors from analytical expected loss; tolerance 4.5 SE.`,
    );
    const cohort =
      t.source?.imported && imported
        ? splitHistoricalMortgage(imported)
        : (() => {
            const all = generateMortgage({
              ...DEFAULT_MORTGAGE,
              seed: 43,
              count: 10000,
              balance: 2e9,
            });
            return {
              train: all.slice(0, 6000),
              validation: all.slice(6000, 8000),
              test: all.slice(8000),
            };
          })();
    const ids = [...cohort.train, ...cohort.validation, ...cohort.test].map(
      (l) => l.loan_id,
    );
    const logistic = t.models.find((m) => m.name === "Logistic")!;
    const meanError = Math.max(
      ...FEATURES.map((_, j) =>
        Math.abs(
          cohort.train.reduce((s, l) => s + loanFeatures(l)[j], 0) /
            cohort.train.length -
            (logistic.means?.[j] ?? NaN),
        ),
      ),
    );
    check(
      "011",
      "Leakage and preprocessing",
      new Set(ids).size === ids.length && meanError < 1e-8,
      `Unique cohort IDs ${new Set(ids).size}/${ids.length}; maximum training mean error ${meanError.toExponential(2)}. Predictors: ${FEATURES.join(", ")}.`,
    );
    const shifted = stressProbabilities(r.probabilities, {
      ...SCENARIOS.Baseline,
      unemployment: 5,
    });
    check(
      "012",
      "Scenario propagation",
      shifted.every((p, i) => p > r.probabilities[i]),
      "A +1 pp unemployment shock increases all modeled probabilities under the assumed positive coefficient.",
    );
    const marginal = calibrateMean(
      loans.map(() => 0.03),
      0.03,
    ).probabilities;
    const independent = simulateCredit({
      loans,
      base: marginal,
      stress: marginal,
      scenario: { ...SCENARIOS.Baseline, rho: 0 },
      paths: 1000,
      seed: 42,
    }).stress;
    const correlated = simulateCredit({
      loans,
      base: marginal,
      stress: marginal,
      scenario: { ...SCENARIOS.Baseline, rho: 0.45 },
      paths: 1000,
      seed: 42,
    }).stress;
    const zi = independent.se
      ? Math.abs(independent.mean - independent.expected) / independent.se
      : 0;
    const zc = correlated.se
      ? Math.abs(correlated.mean - correlated.expected) / correlated.se
      : 0;
    check(
      "013",
      "Default dependence",
      correlated.std > independent.std && zi < 4.5 && zc < 4.5,
      `Loss SD rho 0: ${independent.std.toFixed(0)}; rho .45: ${correlated.std.toFixed(0)}. Mean deviations ${zi.toFixed(2)}/${zc.toFixed(2)} SE.`,
    );
    check(
      "014",
      "Python/browser parity",
      fixtures.expectedLoss.every(
        (c) => Math.abs(expectedLoss(c.pd, c.lgd, c.ead) - c.expected) < 1e-6,
      ) &&
        fixtures.tranches.every((c) =>
          allocateLoss(c.loss).every(
            (v, i) => Math.abs(v.loss - c.expected[i]) < 0.01,
          ),
        ),
      "Deterministic shared fixtures, USD tolerance 0.01; random streams are not pathwise identical.",
    );
    const balance = loans.reduce((s, l) => s + l.current_balance, 0);
    const deal = {
      ...DEFAULT_DEAL,
      reserve: 0,
      tranches: DEFAULT_DEAL.tranches.map((x) => ({
        ...x,
        principal: (x.principal / 500e6) * balance,
      })),
    };
    const early = (lag: number) =>
      projectDeal(loans, stress, r.scenario.recovery, { ...deal, lag })
        .slice(0, 6)
        .reduce((s, x) => s + x.recoveries, 0);
    const immediate = early(0),
      delayed = early(6);
    check(
      "015",
      "Recovery timing",
      immediate > delayed && delayed === 0,
      `First six months of expected recoveries on 25 loans: immediate ${immediate.toFixed(2)} USD; six-month lag ${delayed.toFixed(2)} USD. Timing reduces early available cash.`,
    );
  } catch (e) {
    warn("ERR", "Validation execution", (e as Error).message);
  }
  self.postMessage({ type: "complete", checks });
};
