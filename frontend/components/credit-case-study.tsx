"use client";
import { useEffect, useRef, useState } from "react";
import Chart from "./chart";
import {
  stressProbability,
  type PortfolioDistribution,
} from "@/lib/economic-scenario";
import {
  CASE_BALANCE,
  CASE_LOANS,
  DEFAULT_CASE,
  caseShock,
  summarizeCase,
  type CaseAssumptions,
} from "@/lib/credit-case";
import type { HistoricalFit } from "@/lib/historical-credit";

const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const pct = (v: number) => (v * 100).toFixed(2) + "%";
type CaseResult = ReturnType<typeof summarizeCase>;
type Trace = {
  name: string;
  formula: string;
  inputs: string;
  result: string;
  source: string;
};
export default function CreditCaseStudy({
  applyToWaterfall,
  addNote,
  onRun,
  launchHistorical,
}: {
  applyToWaterfall: (pd: number, lgd: number, targetLoss: number) => void;
  addNote: (title: string, body: string) => void;
  onRun: (action: string) => void;
  launchHistorical: () => void;
}) {
  const [config, setConfig] = useState<CaseAssumptions>(DEFAULT_CASE);
  const [results, setResults] = useState<{
    base: CaseResult;
    stress: CaseResult;
    config: CaseAssumptions;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const [trace, setTrace] = useState<Trace | null>(null),
    [present, setPresent] = useState(false),
    [step, setStep] = useState(0);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const traceDialog = useRef<HTMLDialogElement>(null);
  const presentationDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (trace) traceDialog.current?.showModal();
  }, [trace]);
  useEffect(() => {
    if (present) presentationDialog.current?.showModal();
  }, [present]);
  const run = () => {
    worker.current?.terminate();
    setBusy(true);
    setError("");
    setResults(null);
    setProgress("Validating assumptions");
    const snapshot = { ...config },
      stressed = stressProbability(snapshot.basePd, caseShock(snapshot)).pd;
    const runStage = (isStress: boolean, base?: CaseResult) => {
      const w = new Worker(
        new URL("../lib/portfolio-stress-worker.ts", import.meta.url),
      );
      worker.current = w;
      w.onmessage = (e: MessageEvent) => {
        if (e.data.type === "progress")
          setProgress(
            `${isStress ? "Stress" : "Baseline"} simulation · ${e.data.done.toLocaleString()} / 50,000 scenarios`,
          );
        if (e.data.type === "complete") {
          const d = e.data.result as PortfolioDistribution;
          const s = summarizeCase(
            isStress ? stressed : snapshot.basePd,
            isStress ? snapshot.stressLgd : snapshot.baseLgd,
            d,
          );
          w.terminate();
          worker.current = null;
          if (!isStress) runStage(true, s);
          else if (base) {
            setResults({ base, stress: s, config: snapshot });
            setBusy(false);
            setProgress("Risk aggregation complete");
            onRun("Completed $500M mortgage stress case · seed 42");
          }
        }
        if (e.data.type === "error") {
          setError(e.data.error);
          setBusy(false);
          w.terminate();
          worker.current = null;
        }
      };
      w.onerror = () => {
        setError("Case simulation failed.");
        setBusy(false);
        w.terminate();
        worker.current = null;
      };
      w.postMessage({
        pd: isStress ? stressed : snapshot.basePd,
        lgd: isStress ? snapshot.stressLgd : snapshot.baseLgd,
        rho: snapshot.rho,
        ead: CASE_BALANCE / CASE_LOANS,
        loans: CASE_LOANS,
        paths: 50000,
        seed: 42,
      });
    };
    runStage(false);
  };
  const stressPd = stressProbability(config.basePd, caseShock(config)).pd;
  const stale =
    results && JSON.stringify(results.config) !== JSON.stringify(config);
  const traceMetric = (name: string) => {
    if (!results) return;
    const c = results.config,
      s = results.stress;
    const common = { source: "frontend/lib/credit-case.ts" };
    const entries: Record<string, Trace> = {
      "Expected loss": {
        ...common,
        name,
        formula: "EL = balance × PD × LGD",
        inputs: `${money(CASE_BALANCE)} × ${pct(s.pd)} × ${pct(s.lgd)}`,
        result: money(s.expected),
      },
      "Default probability": {
        name,
        formula: "PD = logistic(logit(baseline PD) + Σ sensitivity × shock)",
        inputs: `Baseline ${pct(c.basePd)} · unemployment +${c.unemployment} pp · GDP ${c.gdp} pp · rates ${c.rates} bps · housing ${c.housing}%`,
        result: pct(s.pd),
        source: "frontend/lib/economic-scenario.ts",
      },
      "99th percentile loss": {
        name,
        formula: "Empirical quantile at floor((N − 1) × 0.99)",
        inputs: `50,000 correlated scenarios · 10,000 equal exposures · correlation ${pct(c.rho)} · seed 42`,
        result: money(s.p99),
        source: "frontend/lib/portfolio-stress-worker.ts",
      },
      "Unexpected loss": {
        ...common,
        name,
        formula: "UL = standard deviation of simulated portfolio losses",
        inputs: "50,000 scenario losses, population standard deviation",
        result: money(s.unexpected),
      },
      "Credit enhancement": {
        ...common,
        name,
        formula: "Required first-loss share = p99 loss / portfolio balance",
        inputs: `${money(s.p99)} / ${money(CASE_BALANCE)}`,
        result: pct(s.enhancement),
      },
      "Senior impairment": {
        ...common,
        name,
        formula:
          "Senior loss = max(0, loss − equity − mezzanine), capped at senior balance",
        inputs: `p99 loss ${money(s.p99)} · equity $25M · mezzanine $125M`,
        result: money(s.tranche.senior),
      },
      "Loss given default": {
        ...common,
        name,
        formula: "LGD = 1 − recovery rate",
        inputs: `Assumed stress LGD ${pct(s.lgd)}`,
        result: pct(s.lgd),
      },
      "Equity impairment": {
        ...common,
        name,
        formula: "Equity loss = min(p99 loss, equity balance)",
        inputs: `${money(s.p99)} · equity $25M`,
        result: money(s.tranche.equity),
      },
      "Mezzanine impairment": {
        ...common,
        name,
        formula:
          "Mezzanine loss = min(max(0, loss − equity), mezzanine balance)",
        inputs: `${money(s.p99)} · equity $25M · mezzanine $125M`,
        result: money(s.tranche.mezz),
      },
    };
    setTrace(entries[name] || null);
  };
  const rows = results
    ? [
        [
          "Default probability",
          pct(results.base.pd),
          pct(results.stress.pd),
          pct(results.stress.pd - results.base.pd),
        ],
        [
          "Loss given default",
          pct(results.base.lgd),
          pct(results.stress.lgd),
          pct(results.stress.lgd - results.base.lgd),
        ],
        ...(
          [
            ["Expected loss", "expected"],
            ["Unexpected loss", "unexpected"],
            ["99th percentile loss", "p99"],
          ] as const
        ).map(([name, key]) => [
          name,
          money(results.base[key]),
          money(results.stress[key]),
          money(results.stress[key] - results.base[key]),
        ]),
        ...(
          [
            ["Equity impairment", "equity"],
            ["Mezzanine impairment", "mezz"],
            ["Senior impairment", "senior"],
          ] as const
        ).map(([name, key]) => [
          name,
          money(results.base.tranche[key]),
          money(results.stress.tranche[key]),
          money(results.stress.tranche[key] - results.base.tranche[key]),
        ]),
        [
          "Credit enhancement",
          pct(results.base.enhancement),
          pct(results.stress.enhancement),
          pct(results.stress.enhancement - results.base.enhancement),
        ],
      ]
    : [];
  const controls: [keyof CaseAssumptions, string, number, number, number][] = [
    ["basePd", "Baseline PD (%)", 0.1, 20, 0.1],
    ["baseLgd", "Baseline LGD (%)", 0, 100, 1],
    ["stressLgd", "Stress LGD (%)", 0, 100, 1],
    ["unemployment", "Unemployment shock (pp)", 0, 10, 0.5],
    ["gdp", "GDP growth shock (pp)", -15, 0, 0.5],
    ["rates", "Rate shock (bps)", -500, 500, 25],
    ["housing", "Housing shock (%)", -40, 0, 1],
    ["rho", "Asset correlation (%)", 0, 80, 1],
  ];
  const slides = [
    [
      "Research question",
      "What happens to a hypothetical $500 million mortgage portfolio during a severe recession?",
    ],
    [
      "Dataset",
      "10,000 equal-exposure hypothetical loans. Historical credit-card data are evaluated separately.",
    ],
    [
      "Methodology",
      "Illustrative macro sensitivities shift log-odds. A Gaussian factor model simulates correlated defaults.",
    ],
    [
      "Stress results",
      results
        ? `Stress p99 loss is ${money(results.stress.p99)} versus ${money(results.base.p99)} at baseline.`
        : "Run the case to populate results.",
    ],
    [
      "Validation",
      "Both scenarios use 50,000 draws with seed 42. Compare expected loss with simulated mean.",
    ],
    [
      "Limitations",
      "Assumed sensitivities, equal exposures and fixed LGD. Static tranche loss allocation excludes excess spread and timing.",
    ],
    [
      "Conclusion",
      results
        ? `At p99, modeled senior principal loss is ${money(results.stress.tranche.senior)}. Review the assumptions before interpreting this result.`
        : "Run the case to review the conclusion.",
    ],
  ];
  return (
    <section
      id="overview"
      className="research-card"
      aria-label="Mortgage credit stress case study"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">FLAGSHIP CREDIT RESEARCH</div>
          <h2>$500M Mortgage Portfolio Stress Test</h2>
          <p>
            How does a severe recession affect portfolio losses and tranche
            principal?
          </p>
        </div>
        <div className="studio-actions">
          <button className="studio-primary" disabled={busy} onClick={run}>
            Launch Credit Stress Test
          </button>
          <button
            onClick={() => {
              setStep(0);
              setPresent(true);
            }}
          >
            Presentation mode
          </button>
        </div>
      </div>
      <p>
        Hypothetical mortgage case · 10,000 loans · 50,000 scenarios per
        comparison · Common random seed
      </p>
      <details className="studio-explanation">
        <summary>Scenario assumptions</summary>
        <div className="studio-detail-grid">
          {controls.map(([key, label, min, max, increment]) => {
            const scale = ["basePd", "baseLgd", "stressLgd", "rho"].includes(
              key,
            )
              ? 100
              : 1;
            return (
              <label className="studio-field" key={key}>
                {label} · {(config[key] * scale).toFixed(1)}
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={increment}
                  value={config[key] * scale}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, [key]: +e.target.value / scale }))
                  }
                />
              </label>
            );
          })}
        </div>
        <button onClick={() => setConfig(DEFAULT_CASE)}>
          Reset assumptions
        </button>
      </details>
      {busy && (
        <div role="status">
          {progress}
          <button
            onClick={() => {
              worker.current?.terminate();
              worker.current = null;
              setBusy(false);
              setProgress("Cancelled");
            }}
          >
            Cancel
          </button>
        </div>
      )}
      {!busy && progress && <p>{progress}</p>}
      {error && <p role="alert">{error}</p>}
      {results && (
        <>
          {stale && (
            <p className="studio-warning">
              Assumptions changed. Run again to update the comparison.
            </p>
          )}
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>Baseline</th>
                  <th>Severe stress</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, a, b, d]) => (
                  <tr key={name}>
                    <td>
                      <button onClick={() => traceMetric(name)}>{name}</button>
                    </td>
                    <td>{a}</td>
                    <td>{b}</td>
                    <td>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Chart
            data={results.base.quantiles.map((v, i) => ({
              percentile: i,
              Baseline: v,
              Stress: results.stress.quantiles[i],
            }))}
            x="percentile"
            lines={["Baseline", "Stress"]}
            kind="line"
          />
          <small>
            Shared percentile and loss axes. Static tranche allocation assumes
            5% equity, 25% mezzanine and 70% senior.
          </small>
          <details className="studio-explanation">
            <summary>Tranche loss distributions</summary>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Tranche</th>
                    <th>Baseline expected loss</th>
                    <th>Stress expected loss</th>
                    <th>Stress impairment probability</th>
                  </tr>
                </thead>
                <tbody>
                  {(["equity", "mezz", "senior"] as const).map((k) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td>{money(results.base.trancheRisk[k].loss)}</td>
                      <td>{money(results.stress.trancheRisk[k].loss)}</td>
                      <td>
                        {pct(results.stress.trancheRisk[k].events / 50000)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <div className="studio-actions">
            <button
              onClick={() => {
                const s = results.stress;
                const realized = s.lgd
                  ? Math.min(1, s.p99 / (CASE_BALANCE * s.lgd))
                  : 0;
                applyToWaterfall(realized, s.lgd, s.p99);
                window.location.hash = "waterfall-studio";
              }}
            >
              Inspect p99 cash flow waterfall
            </button>
            <button
              onClick={() =>
                addNote(
                  "Mortgage stress case",
                  `Hypothetical $500M portfolio. Baseline expected loss ${money(results.base.expected)}; stress ${money(results.stress.expected)}. Stress p99 ${money(results.stress.p99)}. Static senior impairment ${money(results.stress.tranche.senior)}. Seed 42. Assumptions: ${JSON.stringify(results.config)}. Illustrative macro sensitivities and Gaussian dependence.`,
                )
              }
            >
              Add case to report
            </button>
          </div>
          <p>
            Simulated mean versus analytical expectation · Baseline{" "}
            {money(results.base.mean)} / {money(results.base.expected)} · Stress{" "}
            {money(results.stress.mean)} / {money(results.stress.expected)}.
          </p>
          <button onClick={launchHistorical}>
            Review historical credit validation
          </button>
        </>
      )}
      {trace && (
        <dialog
          ref={traceDialog}
          className="studio-panel trace-drawer"
          onCancel={() => setTrace(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTrace(null);
          }}
          aria-label={"Calculation inspection: " + trace.name}
        >
          <button onClick={() => setTrace(null)}>Close inspection</button>
          <h3>{trace.name}</h3>
          <p>{trace.formula}</p>
          <p>{trace.inputs}</p>
          <strong>{trace.result}</strong>
          <p>
            Illustrative assumptions. Static capital allocation excludes cash
            flow timing and excess spread.
          </p>
          <a
            href={`https://github.com/AdityaKanthManne/KBRA_Research_Assistant/blob/main/${trace.source}`}
          >
            View source code
          </a>
        </dialog>
      )}
      {present && (
        <dialog
          ref={presentationDialog}
          className="presentation-overlay"
          onCancel={() => setPresent(false)}
          aria-label="Research presentation"
        >
          <div className="presentation-inner">
            <div className="research-kicker">
              CREDIT RESEARCH PRESENTATION · {step + 1} / {slides.length}
            </div>
            <h1>{slides[step][0]}</h1>
            <p>{slides[step][1]}</p>
            <div className="studio-actions">
              <button
                disabled={step === 0}
                onClick={() => setStep((s) => s - 1)}
              >
                Previous
              </button>
              <button
                disabled={step === slides.length - 1}
                onClick={() => setStep((s) => s + 1)}
              >
                Next
              </button>
              <button onClick={() => setPresent(false)}>
                Exit presentation
              </button>
            </div>
          </div>
        </dialog>
      )}
    </section>
  );
}
