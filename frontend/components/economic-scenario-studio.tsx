"use client";
import { useEffect, useRef, useState } from "react";
import Chart from "./chart";
import {
  SHOCKS,
  SENSITIVITIES,
  stressProbability,
  type Shock,
  type PortfolioDistribution,
} from "@/lib/economic-scenario";
const labels: Record<keyof Shock, string> = {
  rates: "Interest rates (bps)",
  unemployment: "Unemployment (pp)",
  gdp: "GDP growth (pp)",
  inflation: "Inflation (pp)",
  housing: "Housing prices (%)",
  spreads: "Credit spreads (bps)",
};
const limits: Record<keyof Shock, [number, number, number]> = {
  rates: [-500, 500, 25],
  unemployment: [-5, 10, 0.5],
  gdp: [-10, 10, 0.5],
  inflation: [-5, 10, 0.5],
  housing: [-40, 30, 1],
  spreads: [-200, 500, 10],
};
const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const pct = (v: number) => (v * 100).toFixed(2) + "%";
export default function EconomicScenarioStudio({
  onRun,
  applyToWaterfall,
  addNote,
}: {
  onRun?: (action: string) => void;
  applyToWaterfall: (pd: number, lgd?: number) => void;
  addNote: (title: string, body: string) => void;
}) {
  const [preset, setPreset] = useState("Baseline"),
    [shock, setShock] = useState<Shock>(SHOCKS.Baseline);
  const [base, setBase] = useState(0.04),
    [lgd, setLgd] = useState(0.4),
    [ead, setEad] = useState(100000),
    [rho, setRho] = useState(0.2);
  const [paths, setPaths] = useState(50000),
    [seed, setSeed] = useState(42),
    [percentile, setPercentile] = useState(99);
  const [result, setResult] = useState<PortfolioDistribution | null>(null),
    [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0),
    [error, setError] = useState(""),
    [applied, setApplied] = useState(false);
  const [runKey, setRunKey] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const stress = stressProbability(base, shock);
  const key = JSON.stringify({ base, shock, lgd, ead, rho, paths, seed });
  const run = () => {
    if (
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 4294967295 ||
      !Number.isFinite(ead) ||
      ead <= 0
    ) {
      setError("Check exposure and seed.");
      return;
    }
    worker.current?.terminate();
    setRunning(true);
    setProgress(0);
    setError("");
    setResult(null);
    const w = new Worker(
      new URL("../lib/portfolio-stress-worker.ts", import.meta.url),
    );
    worker.current = w;
    w.onmessage = (e: MessageEvent) => {
      if (e.data.type === "progress") setProgress(e.data.done);
      if (e.data.type === "complete") {
        onRun?.(
          "Portfolio stress simulation · " +
            paths.toLocaleString() +
            " scenarios · seed " +
            seed,
        );
        setResult(e.data.result);
        setRunKey(key);
        setRunning(false);
        w.terminate();
        worker.current = null;
      }
      if (e.data.type === "error") {
        setError(e.data.error);
        setRunning(false);
        w.terminate();
        worker.current = null;
      }
    };
    w.onerror = () => {
      setError("Portfolio simulation failed.");
      setRunning(false);
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ pd: stress.pd, rho, lgd, ead, loans: 10000, paths, seed });
  };
  const chosen =
    result?.losses[Math.floor(((result.losses.length - 1) * percentile) / 100)];
  return (
    <section
      className="research-card economic-studio"
      aria-label="Economic scenario studio"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">CONNECTED STRESS TEST</div>
          <h2>Economic Scenario Studio</h2>
          <p>
            Translate illustrative economic shocks into portfolio losses and
            waterfall assumptions.
          </p>
        </div>
      </div>
      <div className="studio-layout">
        <div className="studio-controls">
          <label className="studio-field">
            Scenario preset
            <select
              value={preset}
              onChange={(e) => {
                setPreset(e.target.value);
                if (SHOCKS[e.target.value]) setShock(SHOCKS[e.target.value]);
                setApplied(false);
              }}
            >
              {[...Object.keys(SHOCKS), "Custom"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {(Object.keys(shock) as (keyof Shock)[]).map((k) => (
            <label className="studio-field" key={k}>
              {labels[k]} · {shock[k]}
              <input
                type="range"
                min={limits[k][0]}
                max={limits[k][1]}
                step={limits[k][2]}
                value={shock[k]}
                onChange={(e) => {
                  setShock((s) => ({ ...s, [k]: +e.target.value }));
                  setPreset("Custom");
                  setApplied(false);
                }}
              />
            </label>
          ))}
        </div>
        <div className="studio-main">
          <div className="studio-panel">
            <h3>Assumed credit transmission</h3>
            <dl className="studio-metrics">
              <div>
                <dt>Baseline annual PD</dt>
                <dd>{pct(base)}</dd>
              </div>
              <div>
                <dt>Stressed annual PD</dt>
                <dd>{pct(stress.pd)}</dd>
              </div>
            </dl>
            <label className="studio-field">
              Baseline PD · {pct(base)}
              <input
                type="range"
                min=".001"
                max=".5"
                step=".001"
                value={base}
                onChange={(e) => setBase(+e.target.value)}
              />
            </label>
            <label className="studio-field">
              Loss given default · {pct(lgd)}
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={lgd}
                onChange={(e) => setLgd(+e.target.value)}
              />
            </label>
            <label className="studio-field">
              Exposure per loan (USD)
              <input
                type="number"
                min="1"
                value={ead}
                onChange={(e) => setEad(+e.target.value)}
              />
            </label>
            <label className="studio-field">
              Asset correlation · {pct(rho)}
              <input
                type="range"
                min="0"
                max=".8"
                step=".01"
                value={rho}
                onChange={(e) => setRho(+e.target.value)}
              />
            </label>
            <div className="studio-actions">
              <button
                onClick={() => {
                  applyToWaterfall(stress.pd);
                  setApplied(true);
                  document
                    .getElementById("waterfall-studio")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                Apply PD to waterfall
              </button>
              {applied && (
                <small>Applied to waterfall annual default rate.</small>
              )}
            </div>
          </div>
          <div className="studio-panel">
            <h3>Correlated portfolio simulation</h3>
            <p>10,000 equal-exposure loans · One-year horizon.</p>
            <div className="studio-actions">
              <label>
                Scenarios{" "}
                <select
                  value={paths}
                  onChange={(e) => setPaths(+e.target.value)}
                >
                  <option value={10000}>10,000</option>
                  <option value={50000}>50,000</option>
                </select>
              </label>
              <label>
                Seed{" "}
                <input
                  type="number"
                  min="0"
                  max="4294967295"
                  value={seed}
                  onChange={(e) => setSeed(+e.target.value)}
                />
              </label>
              <button
                className="studio-primary"
                disabled={running}
                onClick={run}
              >
                {running ? "Simulating…" : "Simulate portfolio"}
              </button>
              {running && (
                <button
                  onClick={() => {
                    worker.current?.terminate();
                    worker.current = null;
                    setRunning(false);
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
            {running && <progress max={paths} value={progress} />}
            {error && <p role="alert">{error}</p>}
            {result && (
              <>
                {key !== runKey && (
                  <p className="studio-warning">
                    Assumptions changed. Run again to update the distribution.
                  </p>
                )}
                <Chart
                  data={result.histogram}
                  x="range"
                  lines={["scenarios"]}
                  kind="bar"
                  height={230}
                />
                <dl className="studio-metrics">
                  <div>
                    <dt>Mean loss</dt>
                    <dd>{money(result.mean)}</dd>
                  </div>
                  <div>
                    <dt>95th percentile</dt>
                    <dd>{money(result.p95)}</dd>
                  </div>
                  <div>
                    <dt>99th percentile</dt>
                    <dd>{money(result.p99)}</dd>
                  </div>
                  <div>
                    <dt>Elapsed</dt>
                    <dd>{(result.elapsedMs / 1000).toFixed(2)}s</dd>
                  </div>
                </dl>
                <label className="studio-field">
                  Investigate percentile · {percentile}
                  <input
                    type="range"
                    min="1"
                    max="100"
                    value={percentile}
                    onChange={(e) => setPercentile(+e.target.value)}
                  />
                </label>
                <strong>
                  Scenario loss ·{" "}
                  {money(
                    result.losses[
                      Math.floor(
                        ((result.losses.length - 1) * percentile) / 100,
                      )
                    ],
                  )}
                </strong>
                <button
                  disabled={key !== runKey || lgd === 0}
                  onClick={() => {
                    const loss =
                      result.losses[
                        Math.floor(
                          ((result.losses.length - 1) * percentile) / 100,
                        )
                      ];
                    applyToWaterfall(loss / (10000 * ead * lgd), lgd);
                    document
                      .getElementById("waterfall-studio")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                >
                  Apply selected loss scenario to waterfall
                </button>
                <button
                  disabled={key !== runKey}
                  onClick={() =>
                    addNote(
                      "Economic stress scenario",
                      `Scenario ${preset}: assumed stressed PD ${pct(stress.pd)}. Portfolio loss p95 ${money(result.p95)}, p99 ${money(result.p99)}. Illustrative sensitivities and conditional normal approximation.`,
                    )
                  }
                >
                  Add findings to notes
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      <details className="studio-explanation">
        <summary>Transmission assumptions</summary>
        <p>
          Stressed log-odds = baseline log-odds + sum of the following assumed
          sensitivities × shock. Rates and spreads are measured per 100 basis
          points. These are illustrative coefficients, not estimated historical
          relationships.
        </p>
        <dl className="studio-metrics">
          {(Object.keys(labels) as (keyof Shock)[]).map((k) => (
            <div key={k}>
              <dt>{labels[k]}</dt>
              <dd>
                {SENSITIVITIES[k].toFixed(3)} per{" "}
                {k === "rates" || k === "spreads" ? "100 bps" : "unit"}
              </dd>
            </div>
          ))}
        </dl>
        <p>
          Portfolio defaults use a one-factor Gaussian dependence model and a
          rounded, bounded normal approximation to conditional binomial counts.
          Equal exposures and constant LGD are assumed.
        </p>
      </details>
    </section>
  );
}
