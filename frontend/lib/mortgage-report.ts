import { download } from "./research";
import { FEATURES, DATA_VERSION, MODEL_VERSION } from "./mortgage-data";
import { mortgageLabel } from "./mortgage-labels";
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
import type { ValidationResult } from "./validation-worker";
type ReportContext = {
  threshold: number;
  fnCost: number;
  fpCost: number;
  capacity: number;
  checks: ValidationResult[] | null;
  reverse: {
    value: number | null;
    outcome: number | null;
    method: string;
    monotonic: boolean;
    basis: string;
  } | null;
};
export const REPORT_TITLE =
  "Economic Stress Transmission in Residential Mortgage Portfolios";
const money = (v: number) =>
  "$" + v.toLocaleString("en-US", { maximumFractionDigits: 0 });
const fields = (obj: object) =>
  Object.entries(obj)
    .map(([k, v]) => k + ": " + String(v))
    .join(" | ");
export function reportSections(
  t: TrainedSession,
  r: RunResult,
  m: ModelResult,
  deal: DealConfig,
  rows: DealMonth[] | null,
  notes: string,
  context?: ReportContext,
) {
  const d = modelDiagnostics(m.test),
    hyp = hypotheses(
      t,
      r,
      m,
      context?.fnCost ?? 5,
      context?.fpCost ?? 1,
      context?.capacity ?? t.split.validation,
      deal,
      context?.checks ?? null,
    );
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
    ["Data quality assessment", fields(t.quality)],
    [
      "Feature engineering",
      `Predictors: ${FEATURES.map(mortgageLabel).join(", ")}. Scaling fitted on training data only. Outcome fields are excluded.`,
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
      `${r.scenario.name}: ${fields(r.scenario)}. Assumed log-odds shift ${macroShift(r.scenario).toFixed(4)}. Mode: ${r.mode}.`,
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
      context?.reverse
        ? JSON.stringify(context.reverse)
        : "Reverse stress search not run. Static senior attachment is the sum of subordinate principal.",
    ],
    [
      "Sensitivity analysis",
      `Scenario assumptions: ${fields(r.scenario)}. Correlation baseline 0.15; stress ${r.scenario.rho}.`,
    ],
    [
      "Model validation",
      reviewResearch(t, r, m, context?.threshold ?? 0.5, rows)
        .map((f) => `${f.severity}: ${f.name}. ${f.evidence}`)
        .join("\n") +
        (context?.checks
          ? "\n" +
            context.checks
              .map((c) => c.id + " " + c.status + " " + c.evidence)
              .join("\n")
          : ""),
    ],
    [
      "Research limitations",
      "Synthetic mortgage outcomes and assumed macro coefficients. One-factor Gaussian dependence. Fixed or bounded uniform recovery. Historical card data are a separate benchmark. Results do not establish real-world accuracy.",
    ],
    [
      "Analyst notes and conclusions",
      notes.trim() || "No analyst conclusion recorded.",
    ],
    [
      "Reproduction instructions",
      `Data ${DATA_VERSION}; model ${MODEL_VERSION}; executed ${r.executedAt}. Load the saved JSON configuration and rerun. Imported data must be supplied again with its matching hash.`,
    ],
    [
      "Technical appendix",
      `Model options: ${fields(t.options)}\nPortfolio: ${fields(t.config)}\nDeal: ${fields({ reserve: deal.reserve, fee: deal.fee, oc: deal.oc, ic: deal.ic, lag: deal.lag, prepay: deal.prepay, divert: deal.divert, proRata: deal.proRata })}\nTranches: ${deal.tranches.map((t) => t.name + " " + money(t.principal) + " coupon " + (100 * t.coupon).toFixed(2) + "%").join("; ")}\nStatic p99 tranche losses: ${allocateLoss(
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
  context?: ReportContext,
) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  let y = 25;
  const clean = (s: string) =>
    s
      .replace(/[–—]/g, "-")
      .replace(/β/g, "beta")
      .replace(/Σ/g, "sum")
      .replace(/±/g, "+/-")
      .replace(/·/g, " | ")
      .replace(/→/g, " to ")
      .replace(/[^\x20-\x7E\n]/g, "");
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
  write("Portfolio loss quantiles", 13, true);
  const left = 28,
    top = y + 4,
    width = 150,
    height = 42;
  const ceiling = Math.max(1, r.base.p999, r.stress.p999);
  pdf.setDrawColor(170, 175, 185);
  pdf.line(left, top, left, top + height);
  pdf.line(left, top + height, left + width, top + height);
  pdf.setFontSize(8);
  pdf.text("0", left - 3, top + height + 4);
  pdf.text("100%", left + width - 8, top + height + 4);
  pdf.text("$" + (ceiling / 1e6).toFixed(0) + "M", left, top - 2);
  for (const [summary, color] of [
    [r.base, [0, 102, 204]],
    [r.stress, [198, 40, 40]],
  ] as const) {
    pdf.setDrawColor(color[0], color[1], color[2]);
    for (let i = 1; i <= 100; i++) {
      const a =
        summary.losses[
          Math.floor(((summary.losses.length - 1) * (i - 1)) / 100)
        ];
      const b =
        summary.losses[Math.floor(((summary.losses.length - 1) * i) / 100)];
      pdf.line(
        left + (width * (i - 1)) / 100,
        top + height * (1 - Math.min(a, ceiling) / ceiling),
        left + (width * i) / 100,
        top + height * (1 - Math.min(b, ceiling) / ceiling),
      );
    }
  }
  y = top + height + 10;
  write(
    "Blue: baseline. Red: comparison. Values above the 99.9th percentile are clipped.",
    9,
  );
  for (const [title, body] of reportSections(
    t,
    r,
    m,
    deal,
    rows,
    notes,
    context,
  )) {
    if (title === "Technical appendix") {
      pdf.addPage();
      y = 22;
    }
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
