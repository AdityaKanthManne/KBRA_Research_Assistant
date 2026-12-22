import { download } from "./research";
import { FEATURES, DATA_VERSION, MODEL_VERSION } from "./mortgage-data";
import { modelDiagnostics, type ModelResult } from "./mortgage-models";
import {
  macroShift,
  allocateLoss,
  type LossSummary,
} from "./credit-transmission";
import {
  dealSummary,
  type DealConfig,
  type DealMonth,
} from "./structured-deal";
import { hypotheses, reviewResearch } from "./credit-review";
import type { TrainedSession, RunResult } from "./research-session";
export const REPORT_TITLE =
  "Economic Stress Transmission in Residential Mortgage Portfolios";
const money = (v: number) =>
  "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
export function reportSections(
  t: TrainedSession,
  r: RunResult,
  m: ModelResult,
  deal: DealConfig,
  rows: DealMonth[] | null,
  notes: string,
) {
  const d = modelDiagnostics(m.test),
    hyp = hypotheses(t, r, m, 5, 1, t.split.validation);
  const summary = (s: LossSummary) =>
    `Mean ${money(s.mean)}; expected ${money(s.expected)}; p99 ${money(s.p99)}; ES99 ${money(s.es99)}.`;
  return [
    [
      "Executive summary",
      `Baseline: ${summary(r.base)} Stress: ${summary(r.stress)}`,
    ],
    [
      "Research objectives",
      "How do macroeconomic conditions affect mortgage default probabilities, portfolio losses and structured finance resilience?",
    ],
    [
      "Research hypotheses",
      hyp
        .map((h) => `${h.id}: ${h.question} ${h.status}. ${h.evidence}`)
        .join("\n"),
    ],
    [
      "Dataset description",
      `${DATA_VERSION}; ${t.quality.count} synthetic loans; balance ${money(t.quality.balance)}. Training ${t.split.train}, validation ${t.split.validation}, test ${t.split.test}. Training source: ${t.source?.name || "Independent synthetic cohort"}.`,
    ],
    ["Data quality assessment", JSON.stringify(t.quality)],
    [
      "Feature engineering",
      `Predictors: ${FEATURES.join(", ")}. Scaling fitted on training data only. Outcome fields are excluded.`,
    ],
    [
      "Mathematical methodology",
      "Logistic or probit links map standardized features to 12-month default probabilities. Portfolio loss sums EAD × LGD × default indicators.",
    ],
    [
      "Credit model results",
      `${m.name}; test ROC-AUC ${d.auc?.toFixed(4)}, Brier ${d.brier.toFixed(4)}, log loss ${d.logLoss.toFixed(4)}. Portfolio mean calibrated to ${(t.config.pd * 100).toFixed(2)}% using log-odds offset ${r.offset.toFixed(4)}.`,
    ],
    [
      "Model comparison",
      t.models
        .map(
          (x) =>
            `${x.name}: validation log loss ${modelDiagnostics(x.validation).logLoss.toFixed(4)}, test ${modelDiagnostics(x.test).logLoss.toFixed(4)}.`,
        )
        .join("\n"),
    ],
    [
      "Macroeconomic stress scenarios",
      `${r.scenario.name}: ${JSON.stringify(r.scenario)}. Assumed log-odds shift ${macroShift(r.scenario).toFixed(4)}. Mode: ${r.mode}.`,
    ],
    [
      "Monte Carlo simulation",
      `${r.paths.toLocaleString()} draws; seed ${r.seed}; ${r.runtimeMs.toFixed(0)} ms. One-factor Gaussian latent defaults, common random numbers.`,
    ],
    [
      "Portfolio loss analysis",
      `Baseline ${summary(r.base)} Stress ${summary(r.stress)} Standard error ${money(r.stress.se)}.`,
    ],
    [
      "Structured finance waterfall",
      rows
        ? `Projected ${rows.length} months. ${dealSummary(rows, deal)
            .map((x) => `${x.name} unpaid ${money(x.unpaid)}`)
            .join("; ")}.`
        : "Monthly projection not run.",
    ],
    [
      "Reverse stress testing",
      "See the reverse stress result in the active workspace if executed. Static senior attachment is the sum of subordinate principal.",
    ],
    [
      "Sensitivity analysis",
      `Scenario assumptions: ${JSON.stringify(r.scenario)}. Correlation baseline 0.15; stress ${r.scenario.rho}.`,
    ],
    [
      "Model validation",
      reviewResearch(t, r, m, 0.5, rows)
        .map((f) => `${f.severity}: ${f.name}. ${f.evidence}`)
        .join("\n"),
    ],
    [
      "Research limitations",
      "Synthetic mortgage outcomes and assumed macro coefficients. One-factor Gaussian dependence. Fixed or bounded uniform recovery. Historical card data are a separate benchmark. Results do not establish real-world accuracy.",
    ],
    ["Conclusions", notes || "No analyst conclusion recorded."],
    [
      "Reproduction instructions",
      `Data ${DATA_VERSION}; model ${MODEL_VERSION}; executed ${r.executedAt}. Load the saved JSON configuration and rerun. Imported data must be supplied again with its matching hash.`,
    ],
    [
      "Technical appendix",
      `Model options ${JSON.stringify(t.options)}. Portfolio ${JSON.stringify(t.config)}. Deal ${JSON.stringify(deal)}. Static p99 tranche losses: ${allocateLoss(
        r.stress.p99,
        deal.tranches,
      )
        .map((x) => x.name + " " + money(x.loss))
        .join("; ")}.`,
    ],
  ];
}
export async function downloadMortgageReport(
  t: TrainedSession,
  r: RunResult,
  m: ModelResult,
  deal: DealConfig,
  rows: DealMonth[] | null,
  notes: string,
) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  let y = 25;
  const clean = (s: string) =>
    s.replace(/[–—]/g, "-").replace(/[^\x20-\x7E\n]/g, "");
  const write = (s: string, size: number, bold = false) => {
    const font = () => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      pdf.setTextColor(32, 33, 36);
    };
    font();
    const lines = pdf.splitTextToSize(clean(s), 170) as string[];
    for (const line of lines) {
      if (y > 274) {
        pdf.addPage();
        y = 22;
        font();
      }
      pdf.text(line, 20, y);
      y += size * 0.44;
    }
    y += 4;
  };
  write(REPORT_TITLE, 19, true);
  write(
    "Prepared by Aditya Kanth Manne | Independent Quantitative Research Project",
    11,
  );
  for (const [title, body] of reportSections(t, r, m, deal, rows, notes)) {
    write(title, 13, true);
    write(body, 10);
  }
  write(
    "Unaffiliated with KBRA. This project does not constitute an official rating or investment recommendation.",
    10,
    true,
  );
  const n = pdf.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    pdf.setPage(i);
    pdf.setFontSize(9);
    pdf.text(`Page ${i} of ${n}`, 190, 288, { align: "right" });
  }
  pdf.save("mortgage-credit-research.pdf");
}
export function exportLossCsv(r: RunResult) {
  download(
    "mortgage-loss-scenarios.csv",
    "sorted_rank,baseline_loss,stress_loss\n" +
      Array.from(r.base.losses, (v, i) =>
        [i + 1, v, r.stress.losses[i]].join(","),
      ).join("\n"),
    "text/csv",
  );
  // Sorted ranks describe marginal quantiles, not paired scenario identities.
}
export function exportDealCsv(rows: DealMonth[], deal: DealConfig) {
  const names = deal.tranches
    .slice(0, -1)
    .map((t) => t.name.replace(/[^a-zA-Z0-9 ]/g, ""));
  const header = [
    "month",
    "begin",
    "interest",
    "scheduled",
    "prepay",
    "defaults",
    "recoveries",
    "fees",
    "reserveDraw",
    "reserve",
    ...names.map((n) => n + "_interest"),
    ...names.map((n) => n + "_principal"),
    ...names.map((n) => n + "_balance"),
    "residual",
    "shortfall",
    "reconciliation",
  ];
  download(
    "mortgage-waterfall.csv",
    header.join(",") +
      "\n" +
      rows
        .map((r) =>
          [
            r.month,
            r.begin,
            r.interest,
            r.scheduled,
            r.prepay,
            r.defaults,
            r.recoveries,
            r.fees,
            r.reserveDraw,
            r.reserve,
            ...r.interestPaid,
            ...r.principalPaid,
            ...r.balances,
            r.residual,
            r.shortfall,
            r.reconciliation,
          ].join(","),
        )
        .join("\n"),
    "text/csv",
  );
}
