"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { assetPath } from "@/lib/deployment";
import {
  diagnostics,
  type HistoricalData,
  type HistoricalFit,
} from "@/lib/historical-credit";
import { thresholdMetrics } from "@/lib/credit-studio";

const pct = (v: number | null) =>
  v === null ? "—" : (v * 100).toFixed(1) + "%";
const names = [
  "September repayment status",
  "Late months in six months",
  "September bill / limit",
  "September payment / limit",
  "Log credit limit",
];
export default function HistoricalCreditStudio({
  addNote,
  onRun,
}: {
  addNote: (title: string, body: string) => void;
  onRun: (action: string) => void;
}) {
  const [fit, setFit] = useState<HistoricalFit | null>(null),
    [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(""),
    [error, setError] = useState("");
  const [penalty, setPenalty] = useState(1),
    [fittedPenalty, setFittedPenalty] = useState(1);
  const [preview, setPreview] = useState<HistoricalData | null>(null);
  const [threshold, setThreshold] = useState(0.5),
    [cost, setCost] = useState(5);
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const run = async () => {
    setBusy(true);
    setError("");
    setStage("Loading historical records");
    worker.current?.terminate();
    try {
      const response = await fetch(assetPath("/demo/uci-credit.json"));
      if (!response.ok) throw new Error("Historical dataset unavailable.");
      const data = (await response.json()) as HistoricalData;
      const w = new Worker(
        new URL("../lib/historical-credit-worker.ts", import.meta.url),
      );
      worker.current = w;
      w.onmessage = (e: MessageEvent) => {
        if (e.data.type === "stage") setStage(e.data.name);
        if (e.data.type === "complete") {
          setFit(e.data.fit);
          setFittedPenalty(penalty);
          setBusy(false);
          setStage("Complete");
          onRun("Fitted historical UCI credit model · 30,000 records");
          w.terminate();
          worker.current = null;
        }
        if (e.data.type === "error") {
          setError(e.data.error);
          setBusy(false);
          w.terminate();
          worker.current = null;
        }
      };
      w.onerror = () => {
        setError("Historical model worker failed.");
        setBusy(false);
        w.terminate();
        worker.current = null;
      };
      w.postMessage({ data, penalty });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const diagnostic = useMemo(() => (fit ? diagnostics(fit.test) : null), [fit]);
  const recommended = useMemo(() => {
    if (!fit) return 0.5;
    let best = 0.5,
      bestCost = Infinity;
    for (let i = 0; i <= 100; i++) {
      const t = i / 100,
        m = thresholdMetrics(fit.validation, t, cost);
      if (m.cost < bestCost) {
        best = t;
        bestCost = m.cost;
      }
    }
    return best;
  }, [fit, cost]);
  const metrics = fit ? thresholdMetrics(fit.test, threshold, cost) : null;
  const accuracy =
    metrics && fit ? (metrics.tp + metrics.tn) / fit.test.length : 0;
  const finding =
    metrics && diagnostic
      ? `At threshold ${pct(threshold)}, the model identifies ${metrics.tp} of ${diagnostic.positives} observed defaults and misses ${metrics.fn}. Accuracy is ${pct(accuracy)} and recall is ${pct(metrics.recall)}. The validation-selected threshold is ${pct(recommended)} at a false-negative cost of ${cost}.`
      : "";
  return (
    <section
      id="historical-credit"
      className="research-card"
      aria-label="Historical credit validation"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">HISTORICAL CREDIT RESEARCH</div>
          <h2>Historical Credit Model Diagnosis</h2>
          <p>
            30,000 observed Taiwanese credit card clients · April–September 2005
            predictors · Next-month default target.
          </p>
        </div>
        <button
          className="studio-primary"
          disabled={busy}
          onClick={() => void run()}
        >
          {busy
            ? "Fitting…"
            : fit
              ? "Refit historical model"
              : "Fit historical model"}
        </button>
      </div>
      <p>
        <a href="https://doi.org/10.24432/C55S3H">I-Cheng Yeh, UCI dataset</a> ·{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> ·
        Derived features, demographics excluded.
      </p>
      <details className="studio-explanation">
        <summary>Explore source records</summary>
        <button
          onClick={async () => {
            try {
              const r = await fetch(assetPath("/demo/uci-credit.json"));
              if (!r.ok) throw new Error();
              setPreview(await r.json());
            } catch {
              setError("Historical records unavailable.");
            }
          }}
        >
          Load record preview
        </button>
        {preview && (
          <>
            <p>
              {preview.rows.length.toLocaleString()} records · Binary next-month
              target · Source SHA-256 {preview.sourceSha256}
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    {preview.features.map((f) => (
                      <th key={f}>{f}</th>
                    ))}
                    <th>Default</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.slice(0, 12).map((r, i) => (
                    <tr key={i}>
                      {r.map((v, j) => (
                        <td key={j}>{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </details>
      <label className="studio-field">
        L2 penalty · {penalty.toFixed(2)}
        <input
          type="range"
          min=".01"
          max="10"
          step=".01"
          value={penalty}
          onChange={(e) => setPenalty(+e.target.value)}
        />
      </label>
      {busy && <p role="status">{stage}</p>}
      {error && <p role="alert">{error}</p>}
      {fit && diagnostic && metrics && (
        <>
          {penalty !== fittedPenalty && (
            <p className="studio-warning">
              Refit to apply the changed penalty.
            </p>
          )}
          <small>
            {fit.trainCount.toLocaleString()} training ·{" "}
            {fit.validation.length.toLocaleString()} validation ·{" "}
            {fit.test.length.toLocaleString()} test · Seed 42 · {fit.iterations}{" "}
            iterations
          </small>
          <h3>Model diagnosis</h3>
          <dl className="studio-metrics">
            {(
              [
                ["ROC-AUC", diagnostic.auc],
                ["Average precision", diagnostic.averagePrecision],
                ["Brier score", diagnostic.brier],
                ["KS", diagnostic.ks],
                ["Score PSI", fit.psi],
              ] as [string, number | null][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v?.toFixed(3) ?? "—"}</dd>
              </div>
            ))}
          </dl>
          <div className="studio-detail-grid">
            <div className="studio-panel">
              <h3>Calibration on test records</h3>
              <svg
                viewBox="0 0 300 220"
                role="img"
                aria-label="Predicted versus observed default calibration"
                style={{ width: "100%", maxHeight: 250 }}
              >
                {[0, 0.25, 0.5, 0.75, 1].map((v) => (
                  <g key={v}>
                    <line
                      x1="38"
                      x2="280"
                      y1={185 - 160 * v}
                      y2={185 - 160 * v}
                      stroke="var(--border)"
                    />
                    <text
                      x="32"
                      y={189 - 160 * v}
                      textAnchor="end"
                      fontSize="10"
                      fill="var(--muted)"
                    >
                      {Math.round(v * 100)}%
                    </text>
                  </g>
                ))}
                <line
                  x1="38"
                  y1="185"
                  x2="280"
                  y2="25"
                  stroke="var(--muted)"
                  strokeDasharray="4 4"
                />
                <polyline
                  fill="none"
                  stroke="#a57512"
                  strokeWidth="2"
                  points={diagnostic.calibration
                    .filter((b) => b.count)
                    .map(
                      (b) =>
                        `${38 + 242 * b.predicted},${185 - 160 * b.observed}`,
                    )
                    .join(" ")}
                />
                {diagnostic.calibration
                  .filter((b) => b.count)
                  .map((b, i) => (
                    <circle
                      key={i}
                      cx={38 + 242 * b.predicted}
                      cy={185 - 160 * b.observed}
                      r="4"
                      fill="#a57512"
                    />
                  ))}
                <text
                  x="160"
                  y="210"
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--muted)"
                >
                  Mean predicted probability
                </text>
              </svg>
              <table>
                <thead>
                  <tr>
                    <th>Records</th>
                    <th>Predicted</th>
                    <th>Observed</th>
                  </tr>
                </thead>
                <tbody>
                  {diagnostic.calibration
                    .filter((b) => b.count)
                    .map((b, i) => (
                      <tr key={i}>
                        <td>{b.count}</td>
                        <td>{pct(b.predicted)}</td>
                        <td>{pct(b.observed)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <div className="studio-panel">
              <h3>Decision threshold</h3>
              <label className="studio-field">
                False-negative cost · {cost}
                <input
                  type="range"
                  min="1"
                  max="20"
                  value={cost}
                  onChange={(e) => setCost(+e.target.value)}
                />
              </label>
              <p>Validation cost minimum · {pct(recommended)}</p>
              <button onClick={() => setThreshold(recommended)}>
                Use validation threshold
              </button>
              <label className="studio-field">
                Test threshold · {pct(threshold)}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step=".01"
                  value={threshold}
                  onChange={(e) => setThreshold(+e.target.value)}
                />
              </label>
              <dl className="studio-metrics">
                {(
                  [
                    ["True positives", metrics.tp],
                    ["False negatives", metrics.fn],
                    ["False positives", metrics.fp],
                    ["True negatives", metrics.tn],
                    ["Precision", pct(metrics.precision)],
                    ["Recall", pct(metrics.recall)],
                    ["Accuracy", pct(accuracy)],
                    ["Decision cost", metrics.cost],
                  ] as [string, string | number][]
                ).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <div className="studio-panel studio-warning">
            <h3>Research finding</h3>
            <p>{finding}</p>
            <p>
              Threshold exploration on the test set is descriptive. Choose
              thresholds using validation data and reserve a fresh test set for
              final evaluation.
            </p>
            <button
              onClick={() =>
                addNote(
                  "Historical credit diagnosis",
                  finding +
                    " UCI credit card cohort, 2005. Random borrower holdout; no temporal validation.",
                )
              }
            >
              Add finding to notes
            </button>
          </div>
          <details className="studio-explanation">
            <summary>Coefficients and feature correlations</summary>
            <p>
              Approximate 95% intervals use the inverse penalized information
              matrix. They are conditional on the model and ignore selection
              uncertainty.
            </p>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Feature</th>
                    <th>Coefficient</th>
                    <th>Approx. 95% interval</th>
                  </tr>
                </thead>
                <tbody>
                  {fit.beta.map((b, i) => (
                    <tr key={i}>
                      <td>{i ? names[i - 1] : "Intercept"}</td>
                      <td>{b.toFixed(3)}</td>
                      <td>
                        {(b - 1.96 * fit.standardErrors[i]).toFixed(3)} to{" "}
                        {(b + 1.96 * fit.standardErrors[i]).toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Correlation</th>
                    {names.map((n, i) => (
                      <th key={n}>X{i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fit.correlations.map((r, i) => (
                    <tr key={i}>
                      <td>X{i + 1}</td>
                      {r.map((v, j) => (
                        <td key={j}>{v.toFixed(2)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          <details className="studio-explanation">
            <summary>Historical model card</summary>
            <p>
              Version 1 · Intended for educational default classification.
              Standardized, L2-penalized logistic regression. Penalty{" "}
              {fittedPenalty}; training-only scaling. Random borrower split
              60/20/20, seed 42. Last fitted {new Date().toLocaleDateString()}.
            </p>
            <p>
              One historical credit card cohort. Origination dates are
              unavailable. Performance is next-month default, with no
              out-of-time validation. Results do not estimate mortgage default
              or establish present-day performance.
            </p>
            <p>
              Source workbook SHA-256 {fit.sourceSha256}. Reproduce by fitting
              with the same penalty and bundled feature extract.
            </p>
          </details>
        </>
      )}
    </section>
  );
}
