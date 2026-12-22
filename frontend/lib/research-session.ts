import type { MortgageConfig, MortgageLoan } from "./mortgage-data";
import type { ModelOptions, ModelResult, ModelName } from "./mortgage-models";
import type { MacroScenario, LossSummary } from "./credit-transmission";
import type { DealConfig } from "./structured-deal";
import { reviewSimulation } from "./credit-transmission";
export type Quality = ReturnType<
  typeof import("./mortgage-data").inspectMortgage
>;
export type TrainedSession = {
  config: MortgageConfig;
  options: ModelOptions;
  portfolio: MortgageLoan[];
  models: ModelResult[];
  quality: Quality;
  cohortQuality: Quality;
  split: { train: number; validation: number; test: number };
  trainedAt: string;
  runtimeMs: number;
  source?: { name: string; sha256: string; imported: boolean };
  excluded?: number;
};
export type RunResult = {
  base: LossSummary;
  stress: LossSummary;
  scenario: MacroScenario;
  model: ModelName;
  paths: number;
  seed: number;
  offset: number;
  probabilities: number[];
  stressedProbabilities: number[];
  executedAt: string;
  runtimeMs: number;
  mode: "stress" | "correlation";
};
export type ExperimentRecord = {
  id: string;
  name: string;
  question: string;
  hypothesis: string;
  dataVersion: string;
  modelVersion: string;
  config: MortgageConfig;
  options: ModelOptions;
  scenario: MacroScenario;
  model: ModelName;
  paths: number;
  seed: number;
  mode: "stress" | "correlation";
  executedAt: string;
  runtimeMs: number;
  results: {
    baseMean: number;
    stressMean: number;
    baseP99: number;
    stressP99: number;
  };
  validation: ReturnType<
    typeof import("./credit-transmission").reviewSimulation
  >;
  notes: string;
  limitations: string;
  conclusion: string;
  source?: { name: string; sha256: string; imported: boolean };
  deal?: DealConfig;
  decision?: {
    threshold: number;
    fnCost: number;
    fpCost: number;
    capacity: number;
  };
  responses?: Record<string, string>;
};
export const EXPERIMENTS = [
  ["EXP-001", "Original credit model baseline"],
  ["EXP-002", "Classification threshold optimization"],
  ["EXP-003", "Logistic regression versus decision tree"],
  ["EXP-004", "Logistic regression versus random forest"],
  ["EXP-005", "Economic recession transmission"],
  ["EXP-006", "Independent versus correlated defaults"],
  ["EXP-007", "Recovery rate sensitivity"],
  ["EXP-008", "Recovery lag sensitivity"],
  ["EXP-009", "Monte Carlo convergence"],
  ["EXP-010", "Reverse stress testing"],
  ["EXP-011", "Tranche impairment comparison"],
  ["EXP-012", "Model robustness and limitations"],
];
export function serializeRun(
  t: TrainedSession,
  r: RunResult,
  name: string,
  notes: string,
  conclusion: string,
  settings?: Pick<ExperimentRecord, "deal" | "decision" | "responses">,
): ExperimentRecord {
  return {
    id: crypto.randomUUID(),
    name,
    question:
      "How do macroeconomic conditions affect mortgage default and tranche losses?",
    hypothesis: "Stress may increase loss dispersion and expected loss.",
    dataVersion: "synthetic-mortgage-v1",
    modelVersion: "credit-transmission-v1",
    config: t.config,
    options: t.options,
    scenario: r.scenario,
    model: r.model,
    paths: r.paths,
    seed: r.seed,
    mode: r.mode,
    executedAt: r.executedAt,
    runtimeMs: r.runtimeMs,
    results: {
      baseMean: r.base.mean,
      stressMean: r.stress.mean,
      baseP99: r.base.p99,
      stressP99: r.stress.p99,
    },
    validation: reviewSimulation(r.stress, r.paths, t.quality),
    source: t.source,
    notes,
    conclusion,
    ...settings,
    limitations:
      "Synthetic mortgages; assumed macro transmission; Gaussian dependence and simplified cash flows.",
  };
}
export function readExperiment(raw: unknown): ExperimentRecord {
  const r = raw as ExperimentRecord;
  if (
    !r ||
    r.dataVersion !== "synthetic-mortgage-v1" ||
    r.modelVersion !== "credit-transmission-v1" ||
    !r.config ||
    !r.options ||
    !r.scenario ||
    ![
      "Logistic",
      "Decision tree",
      "Random forest",
      "Probit",
      "Gradient boosting",
      "Exponential survival",
    ].includes(r.model) ||
    ![100, 1000, 10000, 50000, 100000].includes(r.paths) ||
    !Number.isInteger(r.seed) ||
    !["stress", "correlation"].includes(r.mode) ||
    typeof r.name !== "string"
  )
    throw new Error("Unsupported experiment format or version.");
  return r;
}
