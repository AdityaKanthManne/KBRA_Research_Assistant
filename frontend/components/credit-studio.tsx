"use client";
import { useEffect, useRef, useState } from "react";
import { assetPath } from "@/lib/deployment";
import type { DemoDataset } from "@/lib/browser-models";
import {
  CREDIT_FEATURES,
  explainCredit,
  operatingCurve,
  sigmoid,
  thresholdMetrics,
  type CreditFeature,
  type CreditFit,
  type CreditProfile,
} from "@/lib/credit-studio";

const labels: Record<CreditFeature, string> = {
  ltv: "Loan-to-value (%)",
  dti: "Debt-to-income (%)",
  credit_score: "Credit score",
  loan_age: "Loan age (months)",
  interest_rate: "Interest rate (%)",
};
const ranges: Record<CreditFeature, [number, number, number]> = {
  ltv: [0, 150, 1],
  dti: [0, 80, 1],
  credit_score: [300, 850, 1],
  loan_age: [0, 120, 1],
  interest_rate: [0, 30, 0.1],
};
const pct = (n: number) => (n * 100).toFixed(1) + "%";
function Curve({
  title,
  points,
  point,
  xLabel,
  yLabel,
  xMin = 0,
  xMax = 1,
}: {
  title: string;
  points: [number, number][];
  point: [number, number];
  xLabel: string;
  yLabel: string;
  xMin?: number;
  xMax?: number;
}) {
  const x = (v: number) => 48 + ((v - xMin) / (xMax - xMin)) * 280,
    y = (v: number) => 172 - v * 145;
  return (
    <figure className="credit-curve">
      <figcaption>{title}</figcaption>
      <svg viewBox="0 0 360 215" role="img" aria-label={title}>
        {[0, 0.5, 1].map((v) => (
          <g key={v}>
            <line x1="48" x2="328" y1={y(v)} y2={y(v)} stroke="#deded9" />
            <text x="42" y={y(v) + 4} textAnchor="end">
              {Math.round(v * 100)}%
            </text>
          </g>
        ))}
        <polyline
          points={points.map(([a, b]) => x(a) + "," + y(b)).join(" ")}
          fill="none"
          stroke="#a57512"
          strokeWidth="2.5"
        />
        <circle
          cx={x(Math.max(xMin, Math.min(xMax, point[0])))}
          cy={y(point[1])}
          r="5.5"
          fill="#a44436"
          stroke="white"
          strokeWidth="2"
        />
        <text x="48" y="188" textAnchor="start">
          {xMin === 0 && xMax === 1 ? "0%" : xMin.toFixed(0)}
        </text>
        <text x="328" y="188" textAnchor="end">
          {xMin === 0 && xMax === 1 ? "100%" : xMax.toFixed(0)}
        </text>
        <text x="188" y="208" textAnchor="middle">
          {xLabel}
        </text>
        <text x="48" y="16">
          {yLabel}
        </text>
      </svg>
    </figure>
  );
}
export default function CreditStudio({
  addNote,
  onRun,
}: {
  addNote: (title: string, body: string) => void;
  onRun?: (action: string) => void;
}) {
  const [profile, setProfile] = useState<CreditProfile>({
    ltv: 80,
    dti: 35,
    credit_score: 720,
    loan_age: 24,
    interest_rate: 6.5,
  });
  const [balance, setBalance] = useState(350000),
    [threshold, setThreshold] = useState(0.5),
    [cost, setCost] = useState(5);
  const [regularization, setRegularization] = useState(1),
    [fit, setFit] = useState<CreditFit | null>(null);
  const [fittedC, setFittedC] = useState(1);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const worker = useRef<Worker | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const train = async () => {
    worker.current?.terminate();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(assetPath("/demo/dataset.json"));
      if (!response.ok) throw new Error("Synthetic loan dataset unavailable.");
      const data = (await response.json()) as DemoDataset;
      const w = new Worker(
        new URL("../lib/credit-studio-worker.ts", import.meta.url),
      );
      worker.current = w;
      w.onmessage = (e: MessageEvent) => {
        if (e.data.type === "complete") {
          onRun?.(
            "Fitted synthetic credit model · C " + regularization.toFixed(2),
          );
          setFit(e.data.fit);
          setFittedC(regularization);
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
        setError("Credit model worker failed.");
        setBusy(false);
        w.terminate();
        worker.current = null;
      };
      w.postMessage({ data, regularization });
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const explanation = fit ? explainCredit(fit, profile) : null;
  const metrics = fit
    ? thresholdMetrics(fit.predictions, threshold, cost)
    : null;
  const curve = fit ? operatingCurve(fit.predictions) : [];
  const z = explanation?.logOdds || 0,
    zMax = Math.max(8, Math.ceil(Math.abs(z) + 1));
  const sigPoints = Array.from({ length: 101 }, (_, i): [number, number] => {
    const v = -zMax + (2 * zMax * i) / 100;
    return [v, sigmoid(v)];
  });
  return (
    <section
      className="research-card credit-studio"
      aria-label="Credit risk studio"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">INTERACTIVE MODEL</div>
          <h2>Credit Risk Studio</h2>
          <p>Logistic regression on a synthetic loan portfolio.</p>
        </div>
        <button
          className="studio-primary"
          disabled={busy}
          onClick={() => void train()}
        >
          {busy ? "Fitting model…" : fit ? "Refit model" : "Fit credit model"}
        </button>
      </div>
      <div className="studio-field">
        Inverse L2 penalty C · {regularization.toFixed(2)}
        <input
          aria-label="Logistic regularization C"
          type="range"
          min=".01"
          max="10"
          step=".01"
          value={regularization}
          onChange={(e) => setRegularization(+e.target.value)}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {fit && explanation && metrics ? (
        <>
          <small>
            Trained on {fit.trainCount} synthetic loans · Evaluated on{" "}
            {fit.predictions.length} later loans · Fitted C ={" "}
            {fittedC.toFixed(2)}.
          </small>
          {fittedC !== regularization && (
            <p className="studio-warning">
              Refit to apply the changed penalty.
            </p>
          )}
          <div className="studio-detail-grid">
            <div className="studio-panel">
              <h3>Borrower profile</h3>
              {CREDIT_FEATURES.map((k) => (
                <label className="studio-field" key={k}>
                  {labels[k]} · {profile[k]}
                  <input
                    type="range"
                    min={ranges[k][0]}
                    max={ranges[k][1]}
                    step={ranges[k][2]}
                    value={profile[k]}
                    onChange={(e) =>
                      setProfile((p) => ({ ...p, [k]: +e.target.value }))
                    }
                  />
                </label>
              ))}
              <label className="studio-field">
                Loan balance (USD)
                <input
                  type="number"
                  min="0"
                  value={balance}
                  onChange={(e) => setBalance(Math.max(0, +e.target.value))}
                />
              </label>
              <small>
                Balance is contextual and is not a fitted model feature.
              </small>
            </div>
            <div className="studio-panel">
              <h3>Estimated delinquency probability</h3>
              <div className="credit-probability">
                {pct(explanation.probability)}
              </div>
              <Curve
                title="Logistic sigmoid"
                points={sigPoints}
                point={[z, explanation.probability]}
                xMin={-zMax}
                xMax={zMax}
                xLabel="Log-odds"
                yLabel="Probability"
              />
              <small>
                90+ days delinquent within 12 months. Log-odds z ={" "}
                {z.toFixed(3)}.
              </small>
            </div>
          </div>
          <div className="studio-panel">
            <h3>Log-odds contributions</h3>
            <small>
              Each contribution is the fitted coefficient times the standardized
              feature. Intercept {fit.beta[0].toFixed(3)}.
            </small>
            {explanation.contributions.map((c) => (
              <div className="diverging-row" key={c.feature}>
                <span>{labels[c.feature]}</span>
                <div className="diverging-track">
                  <i
                    style={{
                      left:
                        (c.contribution < 0
                          ? 50 -
                            Math.min(
                              50,
                              (Math.abs(c.contribution) /
                                Math.max(
                                  0.01,
                                  ...explanation.contributions.map((x) =>
                                    Math.abs(x.contribution),
                                  ),
                                )) *
                                50,
                            )
                          : 50) + "%",
                      width:
                        Math.min(
                          50,
                          (Math.abs(c.contribution) /
                            Math.max(
                              0.01,
                              ...explanation.contributions.map((x) =>
                                Math.abs(x.contribution),
                              ),
                            )) *
                            50,
                        ) + "%",
                      background: c.contribution < 0 ? "#6476a6" : "#a57512",
                    }}
                  />
                </div>
                <strong>
                  {c.contribution >= 0 ? "+" : ""}
                  {c.contribution.toFixed(3)}
                </strong>
              </div>
            ))}
            <small>
              Training means: {fit.means.map((v) => v.toFixed(2)).join(" · ")}.
              Scales: {fit.scales.map((v) => v.toFixed(2)).join(" · ")}.
            </small>
          </div>
          <div className="studio-panel">
            <h3>Classification threshold</h3>
            <label className="studio-field">
              Review threshold · {pct(threshold)}
              <input
                type="range"
                min="0"
                max="1"
                step=".01"
                value={threshold}
                onChange={(e) => setThreshold(+e.target.value)}
              />
            </label>
            <label className="studio-field">
              False-negative cost in false-positive units · {cost.toFixed(1)}
              <input
                type="range"
                min="1"
                max="20"
                step=".5"
                value={cost}
                onChange={(e) => setCost(+e.target.value)}
              />
            </label>
            <dl className="studio-metrics">
              {[
                ["True positives", metrics.tp],
                ["True negatives", metrics.tn],
                ["False positives", metrics.fp],
                ["False negatives", metrics.fn],
                ["Precision", pct(metrics.precision)],
                ["Recall", pct(metrics.recall)],
                ["F1", metrics.f1.toFixed(3)],
                ["Review workload", metrics.workload],
                ["Decision cost", metrics.cost.toFixed(1)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <div className="studio-detail-grid">
              <Curve
                title="ROC operating point"
                points={curve.map((p) => [p.fpr, p.recall])}
                point={[metrics.fpr, metrics.recall]}
                xLabel="False positive rate"
                yLabel="True positive rate"
              />
              <Curve
                title="Precision–recall operating point"
                points={curve.map((p) => [p.recall, p.precision])}
                point={[metrics.recall, metrics.precision]}
                xLabel="Recall"
                yLabel="Precision"
              />
            </div>
            <small>
              Threshold exploration uses the held-out synthetic loans. Repeated
              tuning on this set can overfit it.
            </small>
            <button
              onClick={() =>
                addNote(
                  "Credit risk threshold",
                  `Synthetic logistic model, threshold ${pct(threshold)}. Precision ${pct(metrics.precision)}, recall ${pct(metrics.recall)}, review workload ${metrics.workload}, false negatives ${metrics.fn}. This is a delinquency estimate.`,
                )
              }
            >
              Add findings to notes
            </button>
          </div>
        </>
      ) : (
        <p>
          Fit the model to inspect the borrower sigmoid, feature contributions
          and threshold tradeoffs.
        </p>
      )}
    </section>
  );
}
