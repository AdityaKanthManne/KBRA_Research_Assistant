"use client";
import { useMemo, useState } from "react";
import Chart from "./chart";
import { mortgageLabel } from "@/lib/mortgage-labels";
import {
  FEATURES,
  MORTGAGE_LINEAGE,
  inspectMortgage,
  type MortgageLoan,
} from "@/lib/mortgage-data";
import {
  modelDiagnostics,
  chooseThreshold,
  type ModelResult,
} from "@/lib/mortgage-models";
import type { TrainedSession, RunResult } from "@/lib/research-session";
import { allocateLoss, type LossSummary } from "@/lib/credit-transmission";
import {
  DEFAULT_DEAL,
  dealSummary,
  type DealConfig,
  type DealMonth,
} from "@/lib/structured-deal";

export const usd = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
export const pct = (v: number | null | undefined) =>
  v == null ? "—" : (100 * v).toFixed(2) + "%";
export function Metric({
  label,
  value,
  onClick,
}: {
  label: string;
  value: string;
  onClick?: () => void;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{onClick ? <button onClick={onClick}>{value}</button> : value}</dd>
    </div>
  );
}
export function DataExplorer({
  session,
  imported,
  onImport,
  onClear,
}: {
  session: TrainedSession | null;
  imported: MortgageLoan[] | null;
  onImport: (f: File) => void;
  onClear: () => void;
}) {
  const [feature, setFeature] = useState<string>("credit_score"),
    [page, setPage] = useState(0);
  const loans = imported || session?.portfolio || [];
  const q = loans.length
    ? inspectMortgage(
        loans,
        loans.reduce((s, l) => s + l.current_balance, 0),
      )
    : null;
  const numeric = [
    "credit_score",
    "current_balance",
    "loan_to_value",
    "debt_to_income",
  ];
  const bins = useMemo(() => {
    if (!loans.length || !numeric.includes(feature)) return [];
    const values = loans.map((l) => l[feature as keyof MortgageLoan] as number);
    const min = Math.min(...values),
      max = Math.max(...values),
      n = 12;
    const b = Array.from({ length: n }, (_, i) => ({
      range: Math.round(min + ((max - min) * i) / n).toLocaleString(),
      Loans: 0,
    }));
    values.forEach(
      (v) =>
        b[Math.min(n - 1, Math.floor(((v - min) / (max - min || 1)) * n))]
          .Loans++,
    );
    return b;
  }, [loans, feature]);
  const correlations = useMemo(() => {
    const keys = [...FEATURES, "default_flag"] as const;
    const means = keys.map(
      (k) => loans.reduce((s, l) => s + l[k], 0) / Math.max(1, loans.length),
    );
    return keys.map((a, i) =>
      keys.map((b, j) => {
        let xy = 0,
          xx = 0,
          yy = 0;
        for (const l of loans) {
          const x = l[a] - means[i],
            y = l[b] - means[j];
          xy += x * y;
          xx += x * x;
          yy += y * y;
        }
        return xx && yy ? xy / Math.sqrt(xx * yy) : 0;
      }),
    );
  }, [loans]);
  const segments = useMemo(() => {
    const groups: Record<string, { n: number; events: number }> = {};
    for (const l of loans) {
      const k =
        feature === "origination period"
          ? l.origination_date.slice(0, 4)
          : l.loan_to_value < 70
            ? "LTV <70%"
            : l.loan_to_value < 90
              ? "LTV 70–89%"
              : "LTV ≥90%";
      const g = groups[k] || { n: 0, events: 0 };
      g.n++;
      g.events += l.default_flag;
      groups[k] = g;
    }
    return Object.entries(groups)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([group, g]) => ({ group, "Default rate": g.events / g.n }));
  }, [loans, feature]);
  return (
    <div className="lab-stack">
      <h2>Data quality and lineage</h2>
      <p>
        Inspect the synthetic portfolio or import a local mortgage CSV. Imported
        records stay in this browser session.
      </p>
      <label className="studio-field">
        Import mortgage CSV
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = "";
          }}
        />
      </label>
      {imported && <button onClick={onClear}>Remove imported data</button>}
      {!loans.length ? (
        <p>Run the research case to generate the portfolio.</p>
      ) : (
        <>
          <dl className="studio-metrics">
            <Metric label="Loans" value={q!.count.toLocaleString()} />
            <Metric label="Balance" value={usd(q!.balance)} />
            <Metric label="Duplicate IDs" value={String(q!.duplicates)} />
            <Metric label="Invalid records" value={String(q!.invalid)} />
            <Metric
              label="Missing required values"
              value={String(q!.missing)}
            />
            <Metric label="Outlier flags" value={String(q!.outliers)} />
            <Metric
              label="Source"
              value={imported ? "Local CSV" : "Synthetic v1"}
            />
            <Metric label="Features" value={String(FEATURES.length)} />
          </dl>
          <label className="studio-field">
            Distribution
            <select
              value={feature}
              onChange={(e) => setFeature(e.target.value)}
            >
              {[
                ...numeric,
                "geographic_region",
                "default by LTV",
                "origination period",
              ].map((k) => (
                <option key={k} value={k}>
                  {mortgageLabel(k)}
                </option>
              ))}
            </select>
          </label>
          {feature === "origination period" || feature === "default by LTV" ? (
            <Chart
              kind="bar"
              x="group"
              lines={["Default rate"]}
              data={segments}
              percent
            />
          ) : feature === "geographic_region" ? (
            <Chart
              kind="bar"
              x="region"
              lines={["Loans"]}
              data={Object.entries(
                loans.reduce<Record<string, number>>((a, l) => {
                  a[l.geographic_region] = (a[l.geographic_region] || 0) + 1;
                  return a;
                }, {}),
              ).map(([region, Loans]) => ({ region, Loans }))}
            />
          ) : (
            <Chart kind="bar" x="range" lines={["Loans"]} data={bins} />
          )}
          <details className="studio-explanation">
            <summary>Correlation heatmap</summary>
            <table>
              <thead>
                <tr>
                  <th>Feature</th>
                  {[...FEATURES, "default_flag"].map((k) => (
                    <th key={k}>{mortgageLabel(k)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {correlations.map((row, i) => (
                  <tr key={i}>
                    <th>{mortgageLabel([...FEATURES, "default_flag"][i])}</th>
                    {row.map((v, j) => (
                      <td
                        key={j}
                        style={{
                          background: v < 0 ? "#a57512" : "#47636a",
                          color: "white",
                          opacity: 0.45 + 0.55 * Math.abs(v),
                        }}
                      >
                        {v.toFixed(2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Loan",
                    "Observation",
                    "Balance",
                    "Score",
                    "LTV",
                    "DTI",
                    "Default",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loans.slice(page * 10, page * 10 + 10).map((l) => (
                  <tr key={l.loan_id}>
                    <td>{l.loan_id}</td>
                    <td>{l.observation_date}</td>
                    <td>{usd(l.current_balance)}</td>
                    <td>{l.credit_score}</td>
                    <td>{l.loan_to_value}%</td>
                    <td>{l.debt_to_income}%</td>
                    <td>{l.default_flag}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="studio-actions">
            <button disabled={!page} onClick={() => setPage((p) => p - 1)}>
              Previous loans
            </button>
            <span>Page {page + 1}</span>
            <button
              disabled={(page + 1) * 10 >= loans.length}
              onClick={() => setPage((p) => p + 1)}
            >
              Next loans
            </button>
          </div>
        </>
      )}
      <details className="studio-explanation">
        <summary>Transformations and leakage checks</summary>
        {MORTGAGE_LINEAGE.map((s) => (
          <p key={s}>{s}</p>
        ))}
        <p>
          Predictors: {FEATURES.map(mortgageLabel).join(", ")}. Dates, recovery
          amounts, default flags and prepayments are excluded from predictors.
        </p>
        <p>
          CSV imports require a unique loan ID, observation date and
          outcome_end. Training and validation labels are purged at subsequent
          split boundaries.
        </p>
        <a href="https://github.com/AdityaKanthManne/KBRA_Research_Assistant/blob/main/docs/data_dictionary.md">
          CSV data dictionary
        </a>
      </details>
    </div>
  );
}
export function CalibrationPlot({ model }: { model: ModelResult }) {
  const d = modelDiagnostics(model.test),
    bins = d.calibration.filter((b) => b.count);
  return (
    <div className="studio-panel">
      <h3>Test calibration</h3>
      <svg
        viewBox="0 0 310 210"
        role="img"
        aria-label="Calibration predicted versus observed"
        style={{ width: "100%", maxHeight: 240 }}
      >
        <line
          x1="36"
          y1="176"
          x2="288"
          y2="20"
          stroke="var(--muted)"
          strokeDasharray="4 4"
        />
        <polyline
          points={bins
            .map((b) => `${36 + 252 * b.predicted},${176 - 156 * b.observed}`)
            .join(" ")}
          fill="none"
          stroke="#a57512"
          strokeWidth="2"
        />
        {bins.map((b, i) => (
          <circle
            key={i}
            cx={36 + 252 * b.predicted}
            cy={176 - 156 * b.observed}
            r="4"
            fill="#a57512"
          />
        ))}
        <text
          x="162"
          y="199"
          textAnchor="middle"
          fill="var(--muted)"
          fontSize="11"
        >
          Predicted probability
        </text>
        <text x="36" y="14" fill="var(--muted)" fontSize="11">
          Observed rate
        </text>
      </svg>
      <small>
        {bins
          .map((b) => `n=${b.count}: ${pct(b.predicted)} / ${pct(b.observed)}`)
          .join(" · ")}
      </small>
    </div>
  );
}
export function ModelExplorer({
  session,
  model,
  select,
  threshold,
  setThreshold,
  fnCost,
  setFnCost,
  fpCost,
  setFpCost,
  capacity,
  setCapacity,
}: {
  session: TrainedSession;
  model: ModelResult;
  select: (m: ModelResult["name"]) => void;
  threshold: number;
  setThreshold: (n: number) => void;
  fnCost: number;
  setFnCost: (n: number) => void;
  fpCost: number;
  setFpCost: (n: number) => void;
  capacity: number;
  setCapacity: (n: number) => void;
}) {
  const best = useMemo(
    () => chooseThreshold(model.validation, fnCost, fpCost, capacity),
    [model, fnCost, fpCost, capacity],
  );
  const m = useMemo(
    () => modelDiagnostics(model.test, threshold, fnCost, fpCost),
    [model, threshold, fnCost, fpCost],
  );
  const curve = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => {
        const threshold = i / 100;
        let tp = 0,
          fp = 0,
          fn = 0;
        for (const r of model.validation) {
          if (r.probability >= threshold) {
            if (r.target) tp++;
            else fp++;
          } else if (r.target) fn++;
        }
        return {
          threshold: threshold.toFixed(2),
          Cost: fn * fnCost + fp * fpCost,
          Precision: tp + fp ? tp / (tp + fp) : 0,
          Recall: tp + fn ? tp / (tp + fn) : 0,
        };
      }),
    [model, fnCost, fpCost],
  );
  const selected = useMemo(
    () => modelDiagnostics(model.test, best.threshold, fnCost, fpCost),
    [model, best, fnCost, fpCost],
  );
  const other = session.models.find((x) => x.name !== model.name)!;
  const disagreements = model.test
    .map((r, i) => ({ ...r, other: other.test[i].probability }))
    .sort(
      (a, b) =>
        Math.abs(b.probability - b.other) - Math.abs(a.probability - a.other),
    )
    .slice(0, 8);
  const roc = useMemo(
    () =>
      Array.from({ length: 101 }, (_, i) => {
        const th = 1 - i / 100;
        let tp = 0,
          fp = 0,
          tn = 0,
          fn = 0;
        for (const r of model.test) {
          if (r.probability >= th) {
            if (r.target) tp++;
            else fp++;
          } else if (r.target) fn++;
          else tn++;
        }
        return {
          x: (fp / (fp + tn || 1)).toFixed(3),
          TPR: tp / (tp + fn || 1),
          Precision: tp / (tp + fp || 1),
          Recall: tp / (tp + fn || 1),
        };
      }),
    [model],
  );
  return (
    <div className="lab-stack">
      <h2>Credit model comparison</h2>
      <p>
        All models use identical training, validation and test loans. Select
        models using validation loss. Test results are descriptive.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {[
                "Model",
                "ROC-AUC",
                "Avg precision",
                "Brier",
                "Log loss",
                "Accuracy",
                "Precision",
                "Recall",
                "F1",
                "Fit ms",
                "Predict ms",
                "Nodes / parameters",
              ].map((k) => (
                <th key={k}>{mortgageLabel(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {session.models.map((x) => {
              const d = modelDiagnostics(x.test, threshold, fnCost, fpCost);
              return (
                <tr key={x.name}>
                  <td>
                    <button onClick={() => select(x.name)}>{x.name}</button>
                  </td>
                  {[d.auc, d.averagePrecision, d.brier, d.logLoss].map(
                    (v, i) => (
                      <td key={i}>{v?.toFixed(3) ?? "—"}</td>
                    ),
                  )}
                  <td>{pct(d.accuracy)}</td>
                  <td>{pct(d.precision)}</td>
                  <td>{pct(d.recall)}</td>
                  <td>{d.f1.toFixed(3)}</td>
                  <td>{x.trainMs.toFixed(0)}</td>
                  <td>{x.predictMs.toFixed(0)}</td>
                  <td>{x.complexity}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <label className="studio-field">
        Active model
        <select
          value={model.name}
          onChange={(e) => select(e.target.value as ModelResult["name"])}
        >
          {session.models.map((x) => (
            <option key={x.name}>{x.name}</option>
          ))}
        </select>
      </label>
      <div className="studio-detail-grid">
        <CalibrationPlot model={model} />
        <div className="studio-panel">
          <h3>Feature importance</h3>
          <small>
            {model.coefficients
              ? "Absolute standardized coefficients, normalized"
              : "Total split impurity reduction, normalized"}
          </small>
          {FEATURES.map((f, i) => (
            <div key={f}>
              <span>
                {mortgageLabel(f)} · {pct(model.importance[i])}
              </span>
              <div className="quant-bar-track">
                <span
                  style={{
                    width: pct(model.importance[i]),
                    background: "#a57512",
                  }}
                />
              </div>
            </div>
          ))}
        </div>
        <div className="studio-panel">
          <h3>ROC and precision–recall</h3>
          <Chart
            data={roc}
            x="x"
            lines={["TPR"]}
            kind="line"
            percent
            height={190}
          />
          <Chart
            data={roc}
            x="Recall"
            lines={["Precision"]}
            kind="line"
            percent
            height={190}
          />
          <small>
            ROC horizontal axis is false positive rate. Curves use a 0.01
            threshold grid.
          </small>
        </div>
      </div>
      {model.coefficients && (
        <details className="studio-explanation">
          <summary>Model equation and coefficients</summary>
          <p>
            {model.name === "Exponential survival"
              ? "P(default by 12 months) = 1 − exp(−12 exp(β₀ + Σ βⱼ zⱼ))"
              : model.name === "Probit"
                ? "P(default) = Φ(β₀ + Σ βⱼ zⱼ)"
                : "P(default) = σ(β₀ + Σ βⱼ zⱼ)"}{" "}
            · z = (x − training mean) / training SD.
          </p>
          <table>
            <thead>
              <tr>
                <th>Feature</th>
                <th>Coefficient</th>
                <th>Approx. 95% interval</th>
                <th>Odds ratio (logit only)</th>
                <th>Mean</th>
                <th>Scale</th>
              </tr>
            </thead>
            <tbody>
              {model.coefficients.map((v, i) => (
                <tr key={i}>
                  <td>{i ? mortgageLabel(FEATURES[i - 1]) : "Intercept"}</td>
                  <td>{v.toFixed(4)}</td>
                  <td>
                    {model.standardErrors?.[i] != null
                      ? `[${(v - 1.96 * model.standardErrors[i]).toFixed(3)}, ${(v + 1.96 * model.standardErrors[i]).toFixed(3)}]`
                      : "—"}
                  </td>
                  <td>
                    {model.name === "Logistic" && i
                      ? Math.exp(v).toFixed(3)
                      : "—"}
                  </td>
                  <td>{i ? model.means?.[i - 1].toFixed(2) : "—"}</td>
                  <td>{i ? model.scales?.[i - 1].toFixed(2) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {model.iterations} iterations ·{" "}
            {model.converged ? "Converged" : "Iteration limit reached"}
          </p>
        </details>
      )}
      <div className="studio-panel">
        <h3>Why High Classification Accuracy Can Conceal Credit Risk</h3>
        <p>
          At the active test threshold, {pct(m.accuracy)} accuracy accompanies{" "}
          {pct(m.recall)} recall. {m.fn} defaults are missed.
        </p>
        <div className="studio-detail-grid">
          {[
            ["False-negative cost", fnCost, setFnCost, 1, 50],
            ["False-positive cost", fpCost, setFpCost, 1, 20],
            [
              "Review capacity",
              capacity,
              setCapacity,
              0,
              session.split.validation,
            ],
          ].map(([label, val, set, min, max]) => (
            <label className="studio-field" key={String(label)}>
              {String(label)} · {String(val)}
              <input
                type="range"
                min={Number(min)}
                max={Number(max)}
                value={Number(val)}
                onChange={(e) => (set as (v: number) => void)(+e.target.value)}
              />
            </label>
          ))}
        </div>
        <label className="studio-field">
          Classification threshold · {pct(threshold)}
          <input
            type="range"
            min="0"
            max="1"
            step=".01"
            value={threshold}
            onChange={(e) => setThreshold(+e.target.value)}
          />
        </label>
        <button onClick={() => setThreshold(Math.min(1, best.threshold))}>
          Use validation-selected threshold
        </button>
        <p>
          Validation cost {best.cost} · workload {best.workload}. Independent
          test cost at selected threshold {selected.cost}.
        </p>
        <dl className="studio-metrics">
          {[
            ["TP", m.tp],
            ["TN", m.tn],
            ["FP", m.fp],
            ["FN", m.fn],
            ["Decision cost", m.cost],
            ["Review workload", m.tp + m.fp],
          ].map(([k, v]) => (
            <Metric key={k} label={String(k)} value={String(v)} />
          ))}
        </dl>
        <Chart
          data={curve}
          x="threshold"
          lines={["Cost"]}
          kind="line"
          height={200}
        />
        <Chart
          data={curve}
          x="threshold"
          lines={["Precision", "Recall"]}
          kind="line"
          percent
          height={200}
        />
        <small>
          Costs are abstract units. Threshold selection uses validation only.
          Capacity is measured on validation.
        </small>
      </div>
      <details className="studio-explanation">
        <summary>Loan-level model disagreement</summary>
        <p>
          {model.name} versus {other.name}, largest test-set probability
          differences.
        </p>
        <table>
          <thead>
            <tr>
              <th>Loan</th>
              <th>{model.name}</th>
              <th>{other.name}</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {disagreements.map((r) => (
              <tr key={r.id}>
                <td>{r.id}</td>
                <td>{pct(r.probability)}</td>
                <td>{pct(r.other)}</td>
                <td>{r.target}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <details className="studio-explanation">
        <summary>Performance by borrower segment</summary>
        {["LTV > 90%", "LTV ≤ 90%"].map((s) => {
          const rows = model.test.filter((r) => r.segment === s);
          return (
            <p key={s}>
              {s} · n={rows.length} · Brier{" "}
              {rows.length ? modelDiagnostics(rows).brier.toFixed(4) : "—"}
            </p>
          );
        })}
      </details>
    </div>
  );
}
export function DealExplorer({
  session,
  run,
  deal,
  setDeal,
  rows,
  onProject,
  busy,
}: {
  session: TrainedSession;
  run: RunResult;
  deal: DealConfig;
  setDeal: (d: DealConfig) => void;
  rows: DealMonth[] | null;
  onProject: () => void;
  busy: boolean;
}) {
  const [month, setMonth] = useState(1),
    [playing, setPlaying] = useState(false);
  // Playback advances only through calculated rows.
  useState(() => {
    return 0;
  });
  const row = rows?.[Math.min(month, rows.length) - 1],
    balance = session.quality.balance;
  const changeTranche = (i: number, key: "principal" | "coupon", v: number) =>
    setDeal({
      ...deal,
      tranches: deal.tranches.map((t, j) => (j === i ? { ...t, [key]: v } : t)),
    });
  const total = deal.tranches.reduce((s, t) => s + t.principal, 0);
  const valid = Math.abs(total - balance) < 0.01;
  return (
    <div className="lab-stack">
      <h2>Structured finance deal builder</h2>
      <p>
        Capital structure reconciles to the active mortgage balance. Loss
        allocation is separate from expected monthly cash flows.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Priority</th>
              <th>Principal</th>
              <th>Coupon</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {deal.tranches.map((t, i) => (
              <tr key={i}>
                <td>
                  <input
                    aria-label={"Tranche name " + (i + 1)}
                    value={t.name}
                    onChange={(e) =>
                      setDeal({
                        ...deal,
                        tranches: deal.tranches.map((x, j) =>
                          j === i ? { ...x, name: e.target.value } : x,
                        ),
                      })
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    value={t.principal}
                    onChange={(e) =>
                      changeTranche(i, "principal", +e.target.value)
                    }
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step=".1"
                    disabled={i === deal.tranches.length - 1}
                    value={+(t.coupon * 100).toFixed(3)}
                    onChange={(e) =>
                      changeTranche(i, "coupon", +e.target.value / 100)
                    }
                  />
                  %
                </td>
                <td>
                  {i > 0 && i < deal.tranches.length - 1 && (
                    <button
                      onClick={() => {
                        const tranches = [...deal.tranches];
                        [tranches[i - 1], tranches[i]] = [
                          tranches[i],
                          tranches[i - 1],
                        ];
                        setDeal({ ...deal, tranches });
                      }}
                    >
                      Move up
                    </button>
                  )}
                  {i > 0 && i < deal.tranches.length - 1 && (
                    <button
                      onClick={() =>
                        setDeal({
                          ...deal,
                          tranches: deal.tranches.filter((_, j) => j !== i),
                        })
                      }
                    >
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="studio-actions">
        <button
          disabled={deal.tranches.length >= 8}
          onClick={() =>
            setDeal({
              ...deal,
              tranches: [
                ...deal.tranches.slice(0, -1),
                {
                  name: "Additional debt " + deal.tranches.length,
                  principal: 0,
                  coupon: 0.07,
                },
                deal.tranches[deal.tranches.length - 1],
              ],
            })
          }
        >
          Add debt tranche
        </button>
        <button
          onClick={() =>
            setDeal({
              ...DEFAULT_DEAL,
              tranches: DEFAULT_DEAL.tranches.map((t) => ({
                ...t,
                principal: (t.principal / 500000000) * balance,
              })),
            })
          }
        >
          Reset deal
        </button>
      </div>
      <p className={valid ? "" : "studio-warning"}>
        Capital total {usd(total)} · Difference {usd(total - balance)}
      </p>
      <div className="studio-detail-grid">
        {(
          [
            ["reserve", "Reserve USD", 0, 100000000, 1000000],
            ["fee", "Annual fee %", 0, 0.03, 0.001],
            ["oc", "Minimum OC ratio", 0, 2, 0.05],
            ["ic", "Minimum IC ratio", 0, 3, 0.05],
            ["lag", "Recovery lag months", 0, 36, 1],
            ["prepay", "Annual prepayment", 0, 1, 0.01],
          ] as const
        ).map(([key, label, min, max, step]) => (
          <label className="studio-field" key={key}>
            {label} · {deal[key]}
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={deal[key]}
              onChange={(e) => setDeal({ ...deal, [key]: +e.target.value })}
            />
          </label>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={deal.proRata}
          onChange={(e) => setDeal({ ...deal, proRata: e.target.checked })}
        />{" "}
        Pro rata principal
      </label>
      <label>
        <input
          type="checkbox"
          checked={deal.divert}
          onChange={(e) => setDeal({ ...deal, divert: e.target.checked })}
        />{" "}
        Divert on trigger breach
      </label>
      <h3>Stress p99 static principal losses</h3>
      <dl className="studio-metrics">
        {allocateLoss(run.stress.p99, deal.tranches).map((t) => (
          <Metric key={t.name} label={t.name} value={usd(t.loss)} />
        ))}
      </dl>
      <button
        className="studio-primary"
        disabled={!valid || busy}
        onClick={() => {
          setMonth(1);
          setPlaying(false);
          onProject();
        }}
      >
        {busy ? "Projecting…" : "Project monthly cash flows"}
      </button>
      {row && rows && (
        <>
          <label className="studio-field">
            Month {month} / {rows.length}
            <input
              type="range"
              min="1"
              max={rows.length}
              value={month}
              onChange={(e) => {
                setPlaying(false);
                setMonth(+e.target.value);
              }}
            />
          </label>
          <Playback
            month={month}
            setMonth={setMonth}
            playing={playing}
            setPlaying={setPlaying}
            total={rows.length}
          />
          <dl className="studio-metrics">
            {[
              ["Beginning balance", row.begin],
              ["Interest", row.interest],
              ["Scheduled principal", row.scheduled],
              ["Prepayments", row.prepay],
              ["Defaults", row.defaults],
              ["Recoveries", row.recoveries],
              ["Fees", row.fees],
              ["Reserve draw", row.reserveDraw],
              ["Reserve", row.reserve],
              ["Residual", row.residual],
              ["Shortfall", row.shortfall],
              ["Cash residual", row.reconciliation],
            ].map(([k, v]) => (
              <Metric
                key={String(k)}
                label={String(k)}
                value={usd(Number(v))}
              />
            ))}
          </dl>
          <h3>
            Payment priorities ·{" "}
            {row.trigger ? "Trigger breached" : "Trigger passing"}
          </h3>
          {deal.tranches.slice(0, -1).map((t, i) => (
            <div className="studio-panel" key={t.name}>
              <strong>{t.name}</strong>
              <p>
                Interest {usd(row.interestPaid[i])} · Principal{" "}
                {usd(row.principalPaid[i])} · Ending {usd(row.balances[i])}
              </p>
            </div>
          ))}
          <dl className="studio-metrics">
            {dealSummary(rows, deal).map((t) => (
              <Metric
                key={t.name}
                label={t.name + " WAL"}
                value={t.wal == null ? "—" : t.wal.toFixed(2) + " years"}
              />
            ))}
          </dl>
          <Chart
            data={rows.map((r) => ({
              month: r.month,
              ...Object.fromEntries(
                r.balances.map((v, i) => [deal.tranches[i].name, v]),
              ),
            }))}
            x="month"
            lines={deal.tranches.slice(0, -1).map((t) => t.name)}
            kind="line"
          />
        </>
      )}
    </div>
  );
}
import { useEffect } from "react";
function Playback({
  month,
  setMonth,
  playing,
  setPlaying,
  total,
}: {
  month: number;
  setMonth: (n: number) => void;
  playing: boolean;
  setPlaying: (v: boolean) => void;
  total: number;
}) {
  useEffect(() => {
    if (!playing) return;
    if (month >= total) {
      setPlaying(false);
      return;
    }
    const t = setTimeout(() => setMonth(month + 1), 250);
    return () => clearTimeout(t);
  }, [month, playing, total, setMonth, setPlaying]);
  return (
    <button
      onClick={() => {
        if (!playing && month >= total) setMonth(1);
        setPlaying(!playing);
      }}
    >
      {playing ? "Pause cash flows" : "Play cash flows"}
    </button>
  );
}
