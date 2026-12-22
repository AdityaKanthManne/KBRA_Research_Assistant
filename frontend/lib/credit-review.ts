import { FEATURES, type MortgageLoan } from "./mortgage-data";
import { mortgageLabel } from "./mortgage-labels";
import {
  modelDiagnostics,
  chooseThreshold,
  type ModelResult,
} from "./mortgage-models";
import type { RunResult, TrainedSession } from "./research-session";
import { reviewSimulation } from "./credit-transmission";
import type { DealMonth, DealConfig } from "./structured-deal";
import { DEFAULT_DEAL } from "./structured-deal";
import { allocateLoss, seniorAttachment } from "./credit-transmission";
export type ReviewFinding = {
  name: string;
  severity: "Pass" | "Warning" | "Fail";
  evidence: string;
  investigation: string;
};
export function reviewResearch(
  t: TrainedSession,
  r: RunResult,
  model: ModelResult,
  threshold: number,
  deal: DealMonth[] | null,
): ReviewFinding[] {
  const m = modelDiagnostics(model.test, threshold),
    rate = m.positives / model.test.length;
  const ids = new Set(t.portfolio.map((l) => l.loan_id));
  const overlap = model.test.filter((p) => ids.has(p.id)).length;
  const findings: ReviewFinding[] = [
    ...reviewSimulation(r.stress, r.paths, t.quality).map((c) => ({
      name: c.name,
      severity: c.status as ReviewFinding["severity"],
      evidence: c.evidence,
      investigation:
        c.status === "Pass"
          ? "Retain the reproducible fixture and inputs."
          : "Inspect assumptions and rerun with more draws.",
    })),
    {
      name: "Accuracy and missed events",
      severity: m.accuracy > 0.85 && m.recall < 0.5 ? "Warning" : "Pass",
      evidence: `Accuracy ${(100 * m.accuracy).toFixed(1)}%; recall ${(100 * m.recall).toFixed(1)}%; ${m.fn} missed defaults.`,
      investigation:
        "Compare validation-selected thresholds and review capacity before choosing an operating point.",
    },
    {
      name: "Class imbalance",
      severity: rate < 0.1 ? "Warning" : "Pass",
      evidence: `${m.positives} defaults among ${model.test.length} test loans.`,
      investigation:
        "Inspect precision–recall and calibration alongside accuracy.",
    },
    {
      name: "Feature leakage",
      severity:
        overlap || FEATURES.some((f) => /default|recovery|prepayment/.test(f))
          ? "Fail"
          : "Pass",
      evidence: `Portfolio/test ID overlap ${overlap}; predictors ${FEATURES.map(mortgageLabel).join(", ")}.`,
      investigation:
        "Confirm feature definitions and cohort construction in the source. This check cannot detect every leakage path.",
    },
    {
      name: "Calibration",
      severity: m.calibration.some((b) => b.count) ? "Pass" : "Warning",
      evidence: `${m.calibration.filter((b) => b.count > 0).length} populated probability bins; Brier ${m.brier.toFixed(4)}.`,
      investigation: "Inspect bin counts and observed versus predicted rates.",
    },
    {
      name: "Data provenance",
      severity: "Warning",
      evidence: t.source?.imported
        ? `Local historical CSV ${t.source.name}; SHA-256 ${t.source.sha256}.`
        : "Mortgage outcomes are generated synthetically.",
      investigation:
        "Validate against licensed mortgage observations before any real credit use.",
    },
  ];
  if (deal) {
    const error = Math.max(...deal.map((d) => Math.abs(d.reconciliation)));
    findings.push({
      name: "Cash conservation",
      severity: error < 0.01 ? "Pass" : "Fail",
      evidence: `Maximum monthly residual ${error.toFixed(4)} USD.`,
      investigation:
        "Review monthly sources and uses if the tolerance is exceeded.",
    });
  } else
    findings.push({
      name: "Cash conservation",
      severity: "Warning",
      evidence: "No active monthly projection.",
      investigation: "Run the structured finance projection.",
    });
  return findings;
}
export function hypotheses(
  t: TrainedSession | null,
  r: RunResult | null,
  model: ModelResult | null,
  fnCost: number,
  fpCost: number,
  capacity: number,
  deal: DealConfig = DEFAULT_DEAL,
  checks: { id: string; evidence: string; status: string }[] | null = null,
) {
  const l = t?.models.find((m) => m.name === "Logistic");
  const coeff = l?.coefficients;
  const best = model
    ? chooseThreshold(model.validation, fnCost, fpCost, capacity)
    : null;
  const base = model ? modelDiagnostics(model.test, 0.5, fnCost, fpCost) : null;
  const selected =
    model && best
      ? modelDiagnostics(model.test, best.threshold, fnCost, fpCost)
      : null;
  const coefficientEvidence = (i: number) => {
    const v = coeff?.[i],
      se = l?.standardErrors?.[i];
    return v == null
      ? ""
      : `β = ${v.toFixed(3)}${se == null ? "" : ` · approximate 95% interval [${(v - 1.96 * se).toFixed(3)}, ${(v + 1.96 * se).toFixed(3)}]`}`;
  };
  const fixedExposure =
    t && r
      ? t.portfolio.reduce(
          (s, loan, i) => s + loan.current_balance * r.probabilities[i],
          0,
        )
      : null;
  const attachment = seniorAttachment(deal.tranches);
  const nonlinear = t?.models
    .filter(
      (m) =>
        m.name === "Decision tree" ||
        m.name === "Random forest" ||
        m.name === "Gradient boosting",
    )
    .sort(
      (a, b) =>
        modelDiagnostics(a.validation).logLoss -
        modelDiagnostics(b.validation).logLoss,
    )[0];
  const logistic = t?.models.find((m) => m.name === "Logistic");
  const differences =
    nonlinear && logistic
      ? nonlinear.test.map((p, i) => {
          const loss = (q: number) =>
            -p.target * Math.log(Math.max(1e-12, q)) -
            (1 - p.target) * Math.log(Math.max(1e-12, 1 - q));
          return loss(p.probability) - loss(logistic.test[i].probability);
        })
      : [];
  const delta =
    differences.reduce((a, b) => a + b, 0) / Math.max(1, differences.length);
  const deltaSE = Math.sqrt(
    differences.reduce((a, b) => a + (b - delta) ** 2, 0) /
      Math.max(1, differences.length - 1) /
      Math.max(1, differences.length),
  );
  const entries = [
    [
      "H01",
      "Higher LTV is associated with higher default probability.",
      "Logistic coefficient on standardized LTV.",
      coefficientEvidence(1),
      coeff && coeff[1] > 0,
    ],
    [
      "H02",
      "Higher DTI is associated with higher default probability.",
      "Logistic coefficient on standardized DTI.",
      coefficientEvidence(2),
      coeff && coeff[2] > 0,
    ],
    [
      "H03",
      "Lower credit score is associated with higher default probability.",
      "Logistic coefficient on standardized score.",
      coefficientEvidence(3),
      coeff && coeff[3] < 0,
    ],
    [
      "H04",
      "Deteriorating employment conditions increase mortgage default.",
      "Requires dated macro and mortgage observations.",
      "",
      false,
    ],
    [
      "H05",
      "Higher asset correlation raises extreme losses.",
      "Compare p99 under identical probabilities and recoveries with different correlations.",
      r?.mode === "correlation"
        ? `Baseline ${r.base.p99.toFixed(0)}; comparison ${r.stress.p99.toFixed(0)} USD.`
        : "",
      r?.mode === "correlation" && r.stress.p99 > r.base.p99,
    ],
    [
      "H06",
      "Lower recovery increases expected loss.",
      "Hold default probabilities and exposure fixed in EL = Σ EAD × PD × (1 − recovery).",
      fixedExposure != null && r
        ? `At fixed baseline PD, EL is ${(fixedExposure * (1 - r.scenario.recovery)).toFixed(0)} USD at current recovery and ${(fixedExposure * (1 - Math.max(0, r.scenario.recovery - 0.1))).toFixed(0)} USD at 10 pp lower recovery.`
        : "",
      fixedExposure != null && fixedExposure > 0,
    ],
    [
      "H07",
      "Delayed recoveries increase liquidity pressure.",
      "Compare monthly cash flows with different recovery lags.",
      checks?.find((c) => c.id === "015")?.evidence || "",
      !!checks?.find((c) => c.id === "015" && c.status === "Pass"),
    ],
    [
      "H08",
      "Nonlinear models may improve prediction over logistic regression.",
      "Compare test log loss after validation selection.",
      nonlinear && logistic
        ? `Validation-selected ${nonlinear.name}: test log-loss difference versus logistic ${delta.toFixed(4)} ± ${(1.96 * deltaSE).toFixed(4)} (paired approximate 95% interval).`
        : "",
      delta < 0,
    ],
    [
      "H09",
      "Cost-sensitive thresholds may reduce decision cost.",
      "Select on validation; assess fixed threshold on test.",
      base && selected
        ? `Test cost at 0.50: ${base.cost}; selected: ${selected.cost}.`
        : "",
      base && selected && selected.cost < base.cost,
    ],
    [
      "H10",
      "Subordinate capital protects senior principal.",
      "Reverse-sequential static principal allocation.",
      t
        ? `Senior attachment ${attachment.toFixed(0)} USD. Senior loss just below/above attachment ${allocateLoss(Math.max(0, attachment - 1), deal.tranches)[0].loss.toFixed(2)} / ${allocateLoss(attachment + 1, deal.tranches)[0].loss.toFixed(2)} USD.`
        : "",
      !!t,
    ],
  ] as const;
  return entries.map(([id, question, method, evidence, supported]) => ({
    id,
    question,
    method,
    evidence,
    status: !evidence
      ? id === "H04"
        ? "Insufficient evidence"
        : "Not yet evaluated"
      : id === "H06" || id === "H10"
        ? "Demonstrated under assumed scenario"
        : supported
          ? "Demonstrated under assumed scenario"
          : "Insufficient evidence",
    limitation:
      "Model assumptions limit inference. Coefficient intervals use approximate penalized information and omit model-selection uncertainty. Association does not establish causation.",
    nullHypothesis:
      id === "H01" || id === "H02" || id === "H03"
        ? "Coefficient equals zero."
        : "No improvement or change under the stated comparison.",
    alternative:
      "The specified relationship holds under the evaluated assumptions.",
  }));
}
