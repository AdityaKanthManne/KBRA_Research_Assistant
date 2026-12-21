"use client";
import { useMemo, useState } from "react";
import { DEFAULT_ALPHA, runAlpha, type AlphaConfig } from "@/lib/alpha-builder";
import type { Price } from "@/lib/research";
import Chart from "./chart";

const pct = (v: number | null | undefined) =>
  v == null ? "—" : (v * 100).toFixed(2) + "%";
const controls: [keyof AlphaConfig, string, number, number, number][] = [
  ["momentum", "Momentum weight", -2, 2, 0.1],
  ["reversal", "Reversal weight", -2, 2, 0.1],
  ["lowVol", "Low-volatility weight", -2, 2, 0.1],
  ["window", "Signal window (sessions)", 5, 120, 1],
  ["threshold", "Signal threshold", -3, 3, 0.1],
  ["costBps", "Trading cost (bps)", 0, 100, 1],
];
export default function AlphaBuilder({
  prices,
  bench,
  symbol,
  addNote,
}: {
  prices: Price[];
  bench: Price[];
  symbol: string;
  addNote: (title: string, body: string) => void;
}) {
  const [config, setConfig] = useState<AlphaConfig>(DEFAULT_ALPHA);
  const [saved, setSaved] = useState<AlphaConfig | null>(null);
  const result = useMemo(
    () => runAlpha(prices, bench, config),
    [prices, bench, config],
  );
  const comparison = useMemo(
    () => (saved ? runAlpha(prices, bench, saved) : null),
    [prices, bench, saved],
  );
  const metricRows = [
    [
      "Annualized alpha",
      pct(result?.metrics.alpha),
      pct(comparison?.metrics.alpha),
    ],
    [
      "Beta",
      result?.metrics.beta?.toFixed(2) ?? "—",
      comparison?.metrics.beta?.toFixed(2) ?? "—",
    ],
    [
      "Annualized return",
      pct(result?.metrics.annualReturn),
      pct(comparison?.metrics.annualReturn),
    ],
    [
      "Volatility",
      pct(result?.metrics.volatility),
      pct(comparison?.metrics.volatility),
    ],
    [
      "Holdout alpha",
      pct(result?.holdout?.alpha),
      pct(comparison?.holdout?.alpha),
    ],
  ];
  return (
    <section className="research-card" aria-label="Alpha builder">
      <div className="studio-heading">
        <div>
          <div className="research-kicker">STRATEGY RESEARCH</div>
          <h2>Interactive Alpha Builder</h2>
          <p>
            Combine momentum, short-term reversal and volatility signals on
            aligned daily prices.
          </p>
        </div>
        <button onClick={() => setConfig(DEFAULT_ALPHA)}>
          Reset parameters
        </button>
      </div>
      {!result ? (
        <p>
          Load at least the signal window plus 31 matching asset and benchmark
          prices above.
        </p>
      ) : (
        <div className="studio-layout">
          <div className="studio-controls">
            {controls.map(([key, label, min, max, step]) => (
              <label key={key} className="studio-field">
                {label}
                <input
                  type="number"
                  aria-label={label + " value"}
                  min={min}
                  max={max}
                  step={step}
                  value={config[key]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n))
                      setConfig((c) => ({
                        ...c,
                        [key]: Math.max(
                          min,
                          Math.min(max, step === 1 ? Math.round(n) : n),
                        ),
                      }));
                  }}
                />
                <input
                  type="range"
                  aria-label={label + " slider"}
                  min={min}
                  max={max}
                  step={step}
                  value={config[key]}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, [key]: +e.target.value }))
                  }
                />
              </label>
            ))}
          </div>
          <div className="studio-main">
            <div className="studio-actions">
              <button onClick={() => setSaved({ ...config })}>
                Save comparison
              </button>
              {saved && (
                <button
                  onClick={() => {
                    setConfig(saved);
                  }}
                >
                  Restore comparison
                </button>
              )}
              {saved && (
                <button onClick={() => setSaved(null)}>Clear comparison</button>
              )}
            </div>
            <Chart
              data={result.points}
              lines={["Strategy", "Benchmark"]}
              kind="line"
            />
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Current</th>
                    {saved && <th>Saved</th>}
                  </tr>
                </thead>
                <tbody>
                  {metricRows.map(([label, current, other]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td>{current}</td>
                      {saved && <td>{other}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {result.observations} daily returns · {result.trades} position
              changes · Holdout starts {result.splitDate}.
            </p>
            <button
              onClick={() =>
                addNote(
                  "Alpha strategy · " + (symbol || "Asset"),
                  `Annualized alpha ${pct(result.metrics.alpha)}, holdout alpha ${pct(result.holdout?.alpha)}, cost ${config.costBps} bps per position change. Parameters: ${JSON.stringify(config)}. Long or cash, zero cash yield, benchmark adjusted with zero risk-free rate.`,
                )
              }
            >
              Add findings to notes
            </button>
          </div>
        </div>
      )}
      <details className="studio-explanation">
        <summary>Signal and validation methodology</summary>
        <p>
          Momentum uses the trailing window return divided by daily volatility
          times the square root of the window. Reversal uses the negative latest
          daily return divided by trailing volatility. The low-volatility term
          subtracts daily volatility scaled by 2%. Weighted signals determine a
          long or cash position for the next session. Costs apply on each
          position change. The final 20% of observations are shown as a holdout.
          Parameters are user-selected and can overfit the holdout.
        </p>
      </details>
    </section>
  );
}
