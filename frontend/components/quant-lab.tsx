"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Chart from "./chart";
import {
  creditLoss,
  waterfall,
  simulateTerminal,
  portfolioRisk,
} from "@/lib/quant-lab";
import {
  researchFetch,
  type Price,
  type Note,
  type Filing,
} from "@/lib/research";

const dollars = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
const pct = (v: number) => (v * 100).toFixed(2) + "%";
function Slider({
  label,
  value,
  min,
  max,
  step,
  display,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  change: (n: number) => void;
}) {
  return (
    <label className="slider-label">
      {label} · <strong>{display}</strong>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
function Metrics({ items }: { items: [string, string][] }) {
  return (
    <div className="research-metrics">
      {items.map(([label, value]) => (
        <div key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
function ComparisonBars({
  items,
  format,
  scale,
}: {
  items: { label: string; value: number; color: string }[];
  format: (n: number) => string;
  scale?: number;
}) {
  const max = Math.max(...items.map((i) => Math.abs(i.value)), scale || 0);
  return (
    <div className="quant-visual">
      {items.map((i) => (
        <div className="quant-bar-row" key={i.label}>
          <div>
            <span>{i.label}</span>
            <strong>{format(i.value)}</strong>
          </div>
          <div className="quant-bar-track" aria-hidden="true">
            <span
              style={{
                width: (max ? (Math.abs(i.value) / max) * 100 : 0) + "%",
                background: i.color,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
const gold = "#a57512",
  slate = "#475569",
  rust = "#c06332",
  blue = "#6476a6";
export default function QuantLab({
  symbol,
  prices,
  bench,
  filing,
  addNote,
}: {
  symbol: string;
  prices: Price[];
  bench: Price[];
  filing: Filing | null;
  addNote: (n: Note) => void;
}) {
  const [pd, setPd] = useState(0.04),
    [lgd, setLgd] = useState(0.4),
    [ead, setEad] = useState(1000000);
  const [cash, setCash] = useState(100),
    [senior, setSenior] = useState(70),
    [mezz, setMezz] = useState(25);
  const [drift, setDrift] = useState(0.06),
    [vol, setVol] = useState(0.22),
    [days, setDays] = useState(90);
  const [weight, setWeight] = useState(0.6),
    [shock, setShock] = useState(0.5);
  const [series, setSeries] = useState("FEDFUNDS"),
    [macro, setMacro] = useState<
      {
        date: string;
        value: number | null;
        source?: string;
        vintage?: string;
      }[]
    >([]);
  const [message, setMessage] = useState(""),
    [loading, setLoading] = useState(false);
  const loss = creditLoss(pd, lgd, ead),
    payments = waterfall(cash, senior, mezz);
  const stressedLoss = creditLoss(
    Math.min(1, pd * (1 + shock)),
    Math.min(1, lgd * (1 + shock)),
    ead,
  );
  const sim = simulateTerminal(100, drift, vol, days);
  const risk = portfolioRisk(prices, bench, weight);
  const add = (title: string, body: string) =>
    addNote({ id: crypto.randomUUID(), title, body });
  const [years, setYears] = useState(5);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessage("");
    setMacro([]);
    researchFetch<typeof macro>("/macro/" + series)
      .then((rows) => {
        if (active) setMacro(rows);
      })
      .catch(() => {
        if (active)
          setMessage(
            "Economic data is temporarily unavailable. Please try again later.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [series]);
  const cutoff = new Date();
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - years);
  const recent = macro.filter(
    (r) => r.value !== null && r.date >= cutoff.toISOString().slice(0, 10),
  );
  const stride = Math.max(1, Math.ceil(recent.length / 250));
  const sampled = recent.filter((_, i) => i % stride === 0);
  if (recent.length && sampled.at(-1) !== recent.at(-1))
    sampled.push(recent[recent.length - 1]);
  const macroPoints = sampled.map((r) => ({ date: r.date, value: r.value! }));
  const prompts = [
    "Verify the filing dates and reconcile the latest cash balance with near-term liabilities.",
    "Review interest coverage and identify which assumptions drive the downside scenario.",
    "Check holdout performance and transaction costs before interpreting alpha.",
    "Document data sources, missing values and limitations in the final report.",
  ];
  return (
    <div className="quant-grid">
      <section className="research-card">
        <h2>Credit loss & stress testing</h2>
        <p>
          Expected loss = probability of default × loss given default × exposure
          at default.
        </p>
        <Slider
          label="Probability of default"
          value={pd}
          min={0}
          max={1}
          step={0.01}
          display={pct(pd)}
          change={setPd}
        />
        <Slider
          label="Loss given default"
          value={lgd}
          min={0}
          max={1}
          step={0.01}
          display={pct(lgd)}
          change={setLgd}
        />
        <Slider
          label="Exposure at default"
          value={ead}
          min={0}
          max={10000000}
          step={10000}
          display={dollars(ead)}
          change={setEad}
        />
        <Slider
          label="Stress severity"
          value={shock}
          min={0}
          max={1}
          step={0.05}
          display={pct(shock)}
          change={setShock}
        />
        <Metrics
          items={[
            ["Base expected loss", dollars(loss)],
            [
              "Stressed expected loss",
              dollars(
                creditLoss(
                  Math.min(1, pd * (1 + shock)),
                  Math.min(1, lgd * (1 + shock)),
                  ead,
                ),
              ),
            ],
          ]}
        />
        <h3 className="quant-chart-title">Expected loss by scenario</h3>
        <ComparisonBars
          format={dollars}
          items={[
            { label: "Base", value: loss, color: gold },
            { label: "Stressed", value: stressedLoss, color: rust },
          ]}
        />
        <small>
          Stress scales PD and LGD by 1 + severity, capped at 100%. Assumptions
          are illustrative.
        </small>
        <button
          onClick={() =>
            add(
              symbol + " credit stress",
              `PD ${pct(pd)}, LGD ${pct(lgd)}, EAD ${dollars(ead)}. Expected loss ${dollars(loss)}. Stress severity ${pct(shock)}.`,
            )
          }
        >
          Add to report
        </button>
      </section>
      <section className="research-card">
        <h2>Payment waterfall</h2>
        <p>
          Allocate available cash to senior claims first, followed by mezzanine
          claims.
        </p>
        <Slider
          label="Available cash"
          value={cash}
          min={0}
          max={200}
          step={1}
          display={dollars(cash)}
          change={setCash}
        />
        <Slider
          label="Senior due"
          value={senior}
          min={0}
          max={150}
          step={1}
          display={dollars(senior)}
          change={setSenior}
        />
        <Slider
          label="Mezzanine due"
          value={mezz}
          min={0}
          max={150}
          step={1}
          display={dollars(mezz)}
          change={setMezz}
        />
        <Metrics
          items={[
            ["Senior paid", dollars(payments.senior)],
            ["Mezzanine paid", dollars(payments.mezzanine)],
            ["Residual", dollars(payments.residual)],
            ["Shortfall", dollars(payments.shortfall)],
          ]}
        />
        <h3 className="quant-chart-title">Cash allocation</h3>
        <div
          className="quant-stack"
          role="img"
          aria-label={`Senior ${dollars(payments.senior)}, mezzanine ${dollars(payments.mezzanine)}, residual ${dollars(payments.residual)}`}
        >
          {[
            { label: "Senior", value: payments.senior, color: slate },
            { label: "Mezzanine", value: payments.mezzanine, color: gold },
            { label: "Residual", value: payments.residual, color: blue },
          ].map((i) => (
            <span
              key={i.label}
              style={{
                width: (cash ? (i.value / cash) * 100 : 0) + "%",
                background: i.color,
              }}
            />
          ))}
        </div>
        <div className="quant-legend">
          {[
            ["Senior", slate],
            ["Mezzanine", gold],
            ["Residual", blue],
          ].map(([label, color]) => (
            <span key={label}>
              <i style={{ background: color }} />
              {label}
            </span>
          ))}
        </div>
        <ComparisonBars
          format={dollars}
          scale={senior + mezz}
          items={[
            { label: "Unpaid claims", value: payments.shortfall, color: rust },
          ]}
        />
        <button
          onClick={() =>
            add(
              "Payment waterfall",
              `Cash ${dollars(cash)}. Senior paid ${dollars(payments.senior)}; mezzanine paid ${dollars(payments.mezzanine)}; residual ${dollars(payments.residual)}; shortfall ${dollars(payments.shortfall)}.`,
            )
          }
        >
          Add to report
        </button>
      </section>
      <section className="research-card">
        <h2>Monte Carlo simulation</h2>
        <p>
          Geometric Brownian motion, starting at $100. 3,000 reproducible
          terminal draws.
        </p>
        <Slider
          label="Annual drift"
          value={drift}
          min={-0.5}
          max={0.5}
          step={0.01}
          display={pct(drift)}
          change={setDrift}
        />
        <Slider
          label="Annual volatility"
          value={vol}
          min={0}
          max={1}
          step={0.01}
          display={pct(vol)}
          change={setVol}
        />
        <Slider
          label="Trading days"
          value={days}
          min={1}
          max={252}
          step={1}
          display={String(days)}
          change={setDays}
        />
        <Metrics
          items={[
            ["5th percentile", dollars(sim.p05)],
            ["Median", dollars(sim.median)],
            ["95th percentile", dollars(sim.p95)],
            ["Below initial", pct(sim.below)],
          ]}
        />
        <h3 className="quant-chart-title">Projected percentile paths</h3>
        <Chart
          data={sim.bands}
          x="day"
          lines={["p05", "median", "p95"]}
          kind="line"
          height={230}
        />
        <small>
          Trading days on the horizontal axis. Lines show marginal 5th, 50th and
          95th percentiles.
        </small>
        <h3 className="quant-chart-title">Terminal price distribution</h3>
        <Chart
          data={sim.histogram}
          x="range"
          lines={["draws"]}
          kind="bar"
          height={190}
        />
        <small>Number of simulated terminal prices in each dollar range.</small>
        <small>
          Constant drift and volatility. Results exclude jumps and transaction
          costs.
        </small>
        <button
          onClick={() =>
            add(
              "Monte Carlo scenario",
              `Drift ${pct(drift)}, volatility ${pct(vol)}, horizon ${days} days. Median ${dollars(sim.median)}, 5–95% range ${dollars(sim.p05)}–${dollars(sim.p95)}.`,
            )
          }
        >
          Add to report
        </button>
      </section>
      <section className="research-card">
        <h2>Portfolio risk & validation</h2>
        <p>
          Compare a daily rebalanced mix of the loaded investment and benchmark.
          The final 20% of returns forms a chronological holdout.
        </p>
        <Slider
          label="Investment weight"
          value={weight}
          min={0}
          max={1}
          step={0.05}
          display={pct(weight)}
          change={setWeight}
        />
        {risk ? (
          <>
            <Metrics
              items={[
                ["Annualized volatility", pct(risk.annualVol)],
                ["Daily historical VaR 95%", pct(risk.dailyVar95)],
                ["Training volatility", pct(risk.trainVol)],
                ["Holdout volatility", pct(risk.holdoutVol)],
              ]}
            />
            <h3 className="quant-chart-title">Volatility comparison</h3>
            <ComparisonBars
              format={pct}
              items={[
                { label: "Full period", value: risk.annualVol, color: gold },
                { label: "Training", value: risk.trainVol, color: slate },
                { label: "Holdout", value: risk.holdoutVol, color: blue },
              ]}
            />
            <small>
              {risk.observations} aligned returns · Holdout begins{" "}
              {risk.splitDate}. Historical estimates do not predict future
              losses.
            </small>
            <button
              onClick={() =>
                add(
                  "Portfolio risk validation",
                  `Investment weight ${pct(weight)}. Annual volatility ${pct(risk.annualVol)}. Daily VaR 95% ${pct(risk.dailyVar95)}. Holdout volatility ${pct(risk.holdoutVol)} from ${risk.splitDate}.`,
                )
              }
            >
              Add to report
            </button>
          </>
        ) : (
          <p>
            Load investment and benchmark prices on the dashboard with at least
            31 matching dates. <Link href="/">Open dashboard</Link>
          </p>
        )}
      </section>
      <section className="research-card">
        <h2>Economic data</h2>
        <div className="research-row">
          <select
            aria-label="Economic series"
            value={series}
            onChange={(e) => {
              setSeries(e.target.value);
              setMacro([]);
            }}
          >
            <option value="FEDFUNDS">Federal funds rate</option>
            <option value="CPIAUCSL">Consumer price index</option>
            <option value="UNRATE">Unemployment rate</option>
            <option value="DGS10">10-year Treasury yield</option>
            <option value="T10Y2Y">10Y–2Y spread</option>
          </select>
          <select
            aria-label="Economic chart range"
            value={years}
            onChange={(e) => setYears(+e.target.value)}
          >
            <option value={1}>1 year</option>
            <option value={5}>5 years</option>
            <option value={10}>10 years</option>
          </select>
        </div>
        {loading && <p>Loading economic series…</p>}
        {message && <p role="alert">{message}</p>}
        {macroPoints.length > 0 && (
          <>
            <Chart data={macroPoints} lines={["value"]} kind="line" />
            <small>
              <a
                href={"https://fred.stlouisfed.org/series/" + series}
                target="_blank"
                rel="noreferrer"
              >
                FRED / ALFRED ↗
              </a>{" "}
              · Latest observation {recent.at(-1)?.date}
              {macro.at(-1)?.vintage
                ? " · Vintage " + macro.at(-1)?.vintage
                : ""}
              {stride > 1 ? " · Chart sampled for display" : ""}
            </small>
            <button
              onClick={() =>
                add(
                  "Economic context",
                  `FRED ${series}: ${macroPoints.at(-1)!.value} on ${macroPoints.at(-1)!.date}. Vintage ${macro.at(-1)?.vintage || "current"}.`,
                )
              }
            >
              Add to report
            </button>
          </>
        )}
      </section>
      <section className="research-card">
        <h2>Research checklist</h2>
        <p>
          Rule-based prompts for {filing?.name || symbol || "your investment"}.
          Review and edit each point before using it in a report.
        </p>
        <ul className="research-checklist">
          {prompts.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <button
          onClick={() =>
            add(
              "Research review checklist",
              prompts.map((p) => "• " + p).join("\n"),
            )
          }
        >
          Add checklist to report
        </button>
        <small>
          This checklist uses predefined prompts. No AI service is connected.
        </small>
      </section>
    </div>
  );
}
