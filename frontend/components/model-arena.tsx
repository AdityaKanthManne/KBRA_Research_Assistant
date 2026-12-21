"use client";
import { useEffect, useRef, useState } from "react";
import type { Price } from "@/lib/research";
type Result = {
  method: string;
  iterations: number;
  converged: boolean;
  trainRmse: number;
  testRmse: number;
  coefficients: number[];
  intercept: number;
};
type Progress = {
  stage: string;
  iteration: number;
  loss?: number;
  validation?: number;
  elapsed: number;
};
const pct = (v: number) => (v * 100).toFixed(3) + "%";
export default function ModelArena({
  prices,
  symbol,
  addNote,
  onRun,
}: {
  prices: Price[];
  symbol: string;
  addNote: (title: string, body: string) => void;
  onRun: (action: string) => void;
}) {
  const [lags, setLags] = useState(5),
    [lambda, setLambda] = useState(0.05);
  const [progress, setProgress] = useState<Progress | null>(null),
    [results, setResults] = useState<Result[] | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [runInfo, setRunInfo] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const run = () => {
    if (!Number.isFinite(lambda) || lambda <= 0 || lambda > 10) {
      setError("Use a penalty greater than zero and at most 10.");
      return;
    }
    worker.current?.terminate();
    setResults(null);
    setError("");
    setBusy(true);
    setProgress(null);
    const w = new Worker(
      new URL("../lib/model-arena-worker.ts", import.meta.url),
    );
    worker.current = w;
    w.onmessage = (e: MessageEvent) => {
      if (e.data.type === "progress") setProgress(e.data);
      if (e.data.type === "complete") {
        onRun(
          "Compared OLS, ridge and lasso · " + symbol + " · " + lags + " lags",
        );
        setResults(e.data.results);
        setRunInfo(
          `${e.data.train} training · ${e.data.test} test · Split ${e.data.splitDate} · ${e.data.elapsed.toFixed(0)} ms · ${lags} lags · λ ${lambda}`,
        );
        setBusy(false);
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
      setError("Model worker failed.");
      setBusy(false);
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ prices, lags, lambda });
  };
  return (
    <section className="research-card" aria-label="Model comparison arena">
      <div className="studio-heading">
        <div>
          <div className="research-kicker">MODEL VALIDATION</div>
          <h2>Model Comparison Arena</h2>
          <p>
            Compare OLS, ridge and lasso on the same next-session return target.
          </p>
        </div>
      </div>
      {!prices.length ? (
        <p>Load a price history to run the comparison.</p>
      ) : (
        <>
          <div className="studio-actions">
            <label className="studio-field">
              Return lags · {lags}
              <input
                type="range"
                min="1"
                max="20"
                value={lags}
                onChange={(e) => setLags(+e.target.value)}
              />
            </label>
            <label className="studio-field">
              Regularization λ
              <input
                type="number"
                min=".001"
                max="10"
                step=".01"
                value={lambda}
                onChange={(e) => setLambda(+e.target.value)}
              />
            </label>
            <button className="studio-primary" disabled={busy} onClick={run}>
              Compare models
            </button>
            {busy && (
              <button
                onClick={() => {
                  worker.current?.terminate();
                  worker.current = null;
                  setBusy(false);
                }}
              >
                Cancel
              </button>
            )}
          </div>
          {busy && (
            <p role="status">
              {progress
                ? `${progress.stage} · Iteration ${progress.iteration} · ${progress.elapsed.toFixed(0)} ms`
                : "Starting worker…"}
            </p>
          )}
          {busy && progress?.loss != null && (
            <p>
              Standardized training MSE {progress.loss.toFixed(4)} · Validation
              MSE {progress.validation?.toFixed(4)}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {results && (
            <>
              <p>{runInfo}</p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Train RMSE</th>
                      <th>Test RMSE</th>
                      <th>Iterations</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r) => (
                      <tr key={r.method}>
                        <td>{r.method}</td>
                        <td>{pct(r.trainRmse)}</td>
                        <td>{pct(r.testRmse)}</td>
                        <td>{r.iterations}</td>
                        <td>{r.converged ? "Converged" : "Iteration limit"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <details>
                <summary>Model coefficients</summary>
                {results.map((r) => (
                  <p key={r.method}>
                    {r.method} · Intercept {r.intercept.toFixed(5)} · Lags{" "}
                    {r.coefficients.map((v) => v.toFixed(3)).join(", ")}
                  </p>
                ))}
              </details>
              <button
                onClick={() =>
                  addNote(
                    "Model validation · " + symbol,
                    runInfo +
                      ". " +
                      results
                        .map((r) => `${r.method}: test RMSE ${pct(r.testRmse)}`)
                        .join("; ") +
                      ". Chronological holdout, standardized training features.",
                  )
                }
              >
                Add findings to notes
              </button>
            </>
          )}
        </>
      )}
      <details className="studio-explanation">
        <summary>Evaluation methodology</summary>
        <p>
          Lagged returns predict the next daily return. The first 80% of rows
          train the models and the remaining 20% form the holdout. Feature
          scaling uses training data only. Coordinate descent runs up to 500
          iterations. Validation loss is shown during fitting and can be used to
          inspect overfitting. Repeated tuning on this holdout can bias results.
        </p>
      </details>
    </section>
  );
}
