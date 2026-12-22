"use client";
import study from "@/lib/mortgage-macro-study.json";
import Chart from "./chart";

const pp = (n: number) => n.toFixed(3) + " pp";
const pct = (n: number) => (n * 100).toFixed(1) + "%";
const signed = (n: number) => (n > 0 ? "+" : "") + n.toFixed(3);
const names = {
  persistence: "Persistence",
  autoregressive: "Autoregressive ridge",
  macro: "Macro ridge",
};
const sourceNames: Record<string, string> = {
  DRSFRMACBS: "Federal Reserve · Bank mortgage delinquency",
  UNRATE: "BLS · Unemployment rate",
  USSTHPI: "FHFA · House price index",
};
const macro = study.metrics.macro;
const ar = study.metrics.autoregressive;
const ci = study.mseImprovementCI95;
export default function MortgageEvidence({
  section,
}: {
  section: "brief" | "data" | "models" | "method";
}) {
  const comparison =
    study.deltaR2 < 0
      ? "underperformed"
      : study.deltaR2 > 0
        ? "outperformed"
        : "matched";
  const chart = study.predictions.map((r) => ({
    quarter: r.quarter,
    Observed: r.observed,
    "Autoregressive ridge": r.autoregressive,
    "Macro ridge": r.macro,
  }));
  if (section === "data")
    return (
      <section className="evidence-section">
        <div className="evidence-eyebrow">01 / Historical evidence</div>
        <h3>Source data and preparation</h3>
        <p>
          Quarterly U.S. commercial-bank mortgage delinquency is joined to
          unemployment and house prices. The outcome measures delinquency
          prevalence across bank books.
        </p>
        <div className="evidence-source-list">
          {Object.entries(study.sources).map(([key, s]) => (
            <div key={key}>
              <a href={s.url} target="_blank" rel="noreferrer">
                {sourceNames[key]}
              </a>
              <small>
                {key} · SHA-256 {s.sha256.slice(0, 12)}…
              </small>
            </div>
          ))}
        </div>
        <p>
          Monthly unemployment is averaged only for complete quarters.
          House-price growth and unemployment changes use four-quarter
          differences. Predictors are lagged one quarter. Excluded target
          quarters due to missing lagged inputs ·{" "}
          {study.excludedTargetQuarters.join(", ") || "None"}.
        </p>
        <div className="evidence-periods">
          {Object.entries(study.periods).map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <strong>
                {v.start} – {v.end}
              </strong>
              <span>{v.n} quarters</span>
            </div>
          ))}
        </div>
      </section>
    );
  if (section === "models")
    return (
      <section className="evidence-section">
        <div className="evidence-eyebrow">02 / Historical model evaluation</div>
        <h3>Held-out forecast performance</h3>
        <p>
          Each forecast uses the preceding quarter’s information. Metrics below
          use the same {study.periods.test.n} test quarters.
        </p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Model</th>
                <th>R²</th>
                <th>MAE</th>
                <th>RMSE</th>
              </tr>
            </thead>
            <tbody>
              {(["persistence", "autoregressive", "macro"] as const).map(
                (k) => (
                  <tr key={k}>
                    <th>{names[k]}</th>
                    <td>{study.metrics[k].r2.toFixed(3)}</td>
                    <td>{pp(study.metrics[k].mae)}</td>
                    <td>{pp(study.metrics[k].rmse)}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
        <h4>Observed and forecast delinquency</h4>
        <small>Quarterly rate · percent of bank mortgage balances</small>
        <Chart
          data={chart}
          x="quarter"
          lines={["Observed", "Autoregressive ridge", "Macro ridge"]}
          kind="line"
          height={320}
          precision={2}
          linear
        />
        <h4>Macro coefficients</h4>
        <p>
          Change in forecast delinquency, in percentage points, per one
          percentage-point change in the predictor, holding other inputs fixed.
        </p>
        <dl className="evidence-coefficients">
          {Object.entries(macro.coefficients).map(([k, v]) => (
            <div key={k}>
              <dt>
                {
                  (
                    {
                      delinquency_lag: "Prior-quarter delinquency",
                      delinquency_change_lag:
                        "Prior-quarter change in delinquency",
                      unemployment_change_yoy_lag:
                        "Unemployment change over four quarters",
                      house_price_growth_yoy_lag:
                        "House-price growth over four quarters",
                    } as Record<string, string>
                  )[k]
                }
              </dt>
              <dd>{signed(v)}</dd>
            </div>
          ))}
        </dl>
        <h4>Robustness checks</h4>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Specification</th>
                <th>Holdout R²</th>
                <th>RMSE</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(study.ablations).map(([k, v]) => (
                <tr key={k}>
                  <th>
                    {k === "housing_only"
                      ? "Add housing only"
                      : "Add unemployment only"}
                  </th>
                  <td>{v.r2.toFixed(3)}</td>
                  <td>{pp(v.rmse)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {Object.entries(study.holdoutSubperiods).map(([k, v]) => (
          <p key={k}>
            {k} · {v.n} quarters · autoregressive RMSE{" "}
            {pp(v.autoregressive.rmse)} · macro RMSE {pp(v.macro.rmse)}.
          </p>
        ))}
      </section>
    );
  if (section === "method")
    return (
      <section className="evidence-section">
        <div className="evidence-eyebrow">Research design</div>
        <h3>Question and test</h3>
        <p>
          Do lagged unemployment changes and house-price growth improve
          next-quarter bank mortgage delinquency forecasts beyond the
          delinquency series’ own history?
        </p>
        <p>
          Compare persistence, an autoregressive ridge model and a macro ridge
          model. Choose regularization on the validation period, refit on the
          pre-test sample and evaluate once on the chronological holdout.
          Standardization is fitted on each training sample.
        </p>
        <p>
          Uncertainty uses 2,000 paired circular block bootstrap resamples of
          four quarters, seed 42. The interval describes mean squared-error
          improvement for the fixed holdout predictions.
        </p>
        <p>
          Limitations include revised data, release lags, a short test sample
          and changing bank portfolios. This retrospective exercise does not
          establish causality or a real-time trading signal.
        </p>
        <a href="https://github.com/AdityaKanthManne/KBRA_Research_Assistant/blob/main/scripts/research_mortgage_macro.py">
          Inspect the research code
        </a>
      </section>
    );
  return (
    <section className="evidence-brief" aria-label="Historical research brief">
      <div className="evidence-eyebrow">
        <span className="evidence-dot" /> Historical study · U.S. commercial
        banks
      </div>
      <h3>Do macro signals improve mortgage delinquency forecasts?</h3>
      <p>
        In the {study.periods.test.start}–{study.periods.test.end} holdout, the
        macro model <strong>{comparison}</strong> the autoregressive benchmark.
        The test evaluates observed bank delinquency rates, including loans 30
        days past due and still accruing or in nonaccrual status.
      </p>
      <div className="evidence-kpis">
        <div>
          <small>Autoregressive R²</small>
          <strong>{ar.r2.toFixed(3)}</strong>
          <span>Holdout benchmark</span>
        </div>
        <div>
          <small>Macro model R²</small>
          <strong>{macro.r2.toFixed(3)}</strong>
          <span>Lagged macro signals</span>
        </div>
        <div>
          <small>Change in R²</small>
          <strong>{signed(study.deltaR2)}</strong>
          <span>Macro minus benchmark</span>
        </div>
      </div>
      <div className="evidence-finding">
        <b>Research conclusion</b>
        <p>
          Mean squared-error improvement was {signed(study.mseImprovement)} pp²,
          with a 95% block-bootstrap interval of [{signed(ci[0])},{" "}
          {signed(ci[1])}] pp².{" "}
          {ci[1] < 0
            ? "The interval favors the autoregressive benchmark."
            : ci[0] > 0
              ? "The interval favors the macro model."
              : "The interval includes zero."}{" "}
          The study does not establish a causal effect.
        </p>
      </div>
    </section>
  );
}
