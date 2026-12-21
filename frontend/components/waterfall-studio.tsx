"use client";
import { useEffect, useMemo, useState } from "react";
import Chart from "./chart";
import {
  DEFAULT_WATERFALL,
  simulateWaterfall,
  calibrateDefaultRate,
  type WaterfallConfig,
} from "@/lib/waterfall-studio";
const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
const pct = (v: number) => (v * 100).toFixed(1) + "%";
const fields: [
  keyof WaterfallConfig,
  string,
  number,
  number,
  number,
  boolean,
][] = [
  ["collateral", "Collateral balance", 100000, 10000000, 100000, false],
  ["defaultRate", "Annual default rate", 0, 1, 0.01, true],
  ["recovery", "Recovery rate", 0, 1, 0.01, true],
  ["delay", "Recovery delay (months)", 0, 12, 1, false],
  ["prepay", "Annual prepayment rate", 0, 1, 0.01, true],
  ["assetRate", "Collateral interest rate", 0, 0.25, 0.005, true],
  ["seniorShare", "Senior share", 0, 1, 0.01, true],
  ["mezzShare", "Mezzanine share", 0, 1, 0.01, true],
  ["seniorCoupon", "Senior coupon", 0, 0.25, 0.005, true],
  ["mezzCoupon", "Mezzanine coupon", 0, 0.25, 0.005, true],
  ["reserve", "Initial reserve", 0, 1000000, 10000, false],
  ["fee", "Annual servicing fee", 0, 0.05, 0.001, true],
  ["term", "Collateral term (months)", 12, 60, 1, false],
];
export default function WaterfallStudio({
  addNote,
  stress,
}: {
  addNote: (title: string, body: string) => void;
  stress?: {
    pd: number;
    lgd?: number;
    balance?: number;
    targetLoss?: number;
    run: number;
  } | null;
}) {
  const [config, setConfig] = useState(DEFAULT_WATERFALL);
  const [month, setMonth] = useState(1),
    [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (stress) {
      setConfig((c) => {
        const next = {
          ...c,
          defaultRate: stress.pd,
          ...(stress.lgd === undefined ? {} : { recovery: 1 - stress.lgd }),
          ...(stress.balance === undefined
            ? {}
            : {
                collateral: stress.balance,
                reserve: stress.balance * 0.02,
                seniorShare: 0.7,
                mezzShare: 0.25,
              }),
        };
        if (stress.targetLoss !== undefined)
          next.defaultRate = calibrateDefaultRate(next, stress.targetLoss);
        return next;
      });
      setMonth(1);
      setPlaying(false);
    }
  }, [stress]);
  const rows = useMemo(() => simulateWaterfall(config), [config]);
  const wal = (key: "seniorPrincipal" | "mezzPrincipal") => {
    const paid = rows.reduce((s, r) => s + r[key], 0);
    return paid
      ? rows.reduce((s, r) => s + (r[key] * r.month) / 12, 0) / paid
      : null;
  };
  const row = rows[Math.min(month, rows.length) - 1];
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(
      () => setMonth((m) => Math.min(rows.length, m + 1)),
      500,
    );
    return () => clearInterval(timer);
  }, [playing, rows.length]);
  useEffect(() => {
    if (month >= rows.length && playing) setPlaying(false);
  }, [month, rows.length, playing]);
  const change = (key: keyof WaterfallConfig, value: number) => {
    setPlaying(false);
    setMonth(1);
    setConfig((c) => {
      const next = { ...c, [key]: value };
      if (next.seniorShare + next.mezzShare > 1) {
        if (key === "seniorShare") next.mezzShare = 1 - next.seniorShare;
        else next.seniorShare = 1 - next.mezzShare;
      }
      return next;
    });
  };
  const segments: [string, number, string][] = [
    ["Servicing fees", row.fees, "#6476a6"],
    ["Senior interest", row.seniorInterest, "#475569"],
    ["Senior principal", row.seniorPrincipal, "#748193"],
    ["Mezzanine interest", row.mezzInterest, "#a57512"],
    ["Mezzanine principal", row.mezzPrincipal, "#d4a72c"],
    ["Equity", row.equity, "#62856f"],
  ];
  const total = segments.reduce((s, [, v]) => s + v, 0);
  return (
    <section
      id="waterfall-studio"
      className="research-card waterfall-studio"
      aria-label="Structured finance waterfall studio"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">STRUCTURED FINANCE</div>
          <h2>Cash Flow Waterfall Studio</h2>
          <p>Monthly collateral collections and sequential cash allocation.</p>
        </div>
        <button
          onClick={() => {
            setConfig(DEFAULT_WATERFALL);
            setMonth(1);
            setPlaying(false);
          }}
        >
          Reset assumptions
        </button>
      </div>
      <div className="studio-layout">
        <details className="studio-controls" open>
          <summary>Scenario assumptions</summary>
          {fields.map(([key, label, min, max, step, isPercent]) => (
            <label className="studio-field" key={key}>
              {label} ·{" "}
              {isPercent
                ? pct(config[key])
                : config[key].toLocaleString("en-US")}
              <input
                type="range"
                min={min}
                max={
                  key === "collateral" || key === "reserve"
                    ? Math.max(max, config[key])
                    : max
                }
                step={step}
                value={config[key]}
                onChange={(e) => change(key, +e.target.value)}
              />
            </label>
          ))}
          <label className="studio-field">
            Payment priority
            <select
              value={config.proRata}
              onChange={(e) => change("proRata", +e.target.value)}
            >
              <option value={0}>Sequential</option>
              <option value={1}>Pro rata</option>
            </select>
          </label>
          <label className="studio-field">
            Default timing · {config.timing.toFixed(2)}
            <input
              type="range"
              min="-1"
              max="1"
              step=".1"
              value={config.timing}
              onChange={(e) => change("timing", +e.target.value)}
            />
            <small>Front-loaded ← 0 → Back-loaded</small>
          </label>
          {(
            [
              ["ocTrigger", "Minimum overcollateralization", 2],
              ["icTrigger", "Minimum interest coverage", 3],
            ] as const
          ).map(([key, label, max]) => (
            <label key={key} className="studio-field">
              {label} · {config[key].toFixed(2)}×
              <input
                type="range"
                min="0"
                max={max}
                step=".05"
                value={config[key]}
                onChange={(e) => change(key, +e.target.value)}
              />
            </label>
          ))}
          <label className="studio-field">
            <span>
              <input
                type="checkbox"
                checked={config.diversion === 1}
                onChange={(e) => change("diversion", +e.target.checked)}
              />{" "}
              Divert payments on trigger breach
            </span>
          </label>
        </details>
        <div className="studio-main">
          <div className="studio-actions">
            <button
              onClick={() => {
                if (month === rows.length) setMonth(1);
                setPlaying((v) => !v);
              }}
            >
              {playing ? "Pause" : "Play monthly cash flows"}
            </button>
            <button
              onClick={() => {
                setPlaying(false);
                setMonth(1);
              }}
            >
              Restart
            </button>
          </div>
          <label className="studio-field">
            Month {month} / {rows.length}
            <input
              type="range"
              min={1}
              max={rows.length}
              value={month}
              onChange={(e) => {
                setPlaying(false);
                setMonth(+e.target.value);
              }}
            />
          </label>
          <Chart
            data={rows.map((r) => ({
              month: r.month,
              Collateral: r.collateral,
              Senior: r.seniorBalance,
              Mezzanine: r.mezzBalance,
            }))}
            x="month"
            lines={["Collateral", "Senior", "Mezzanine"]}
            kind="line"
            height={230}
          />
          <h3>Month {month} allocation</h3>
          <div
            className="quant-stack"
            role="img"
            aria-label="Monthly cash allocation"
          >
            {segments.map(([label, v, color]) => (
              <span
                key={label}
                title={label + ": " + money(v)}
                style={{
                  width: (total ? (v / total) * 100 : 0) + "%",
                  background: color,
                }}
              />
            ))}
          </div>
          <dl className="studio-metrics">
            {segments.map(([label, v, color]) => (
              <div key={label}>
                <dt>
                  <i className="waterfall-dot" style={{ background: color }} />
                  {label}
                </dt>
                <dd>{money(v)}</dd>
              </div>
            ))}
            <div>
              <dt>Defaults</dt>
              <dd>{money(row.defaults)}</dd>
            </div>
            <div>
              <dt>Recoveries</dt>
              <dd>{money(row.recoveries)}</dd>
            </div>
            <div>
              <dt>Reserve balance</dt>
              <dd>{money(row.reserve)}</dd>
            </div>
            <div>
              <dt>Reserve draw</dt>
              <dd>{money(row.reserveDraw)}</dd>
            </div>
            <div>
              <dt>OC coverage</dt>
              <dd>{row.oc?.toFixed(2) ?? "—"}×</dd>
            </div>
            <div>
              <dt>IC coverage</dt>
              <dd>{row.ic?.toFixed(2) ?? "—"}×</dd>
            </div>
            <div>
              <dt>Trigger</dt>
              <dd>{row.trigger ? "Breached" : "Passing"}</dd>
            </div>
            <div>
              <dt>Senior WAL (paid principal)</dt>
              <dd>{wal("seniorPrincipal")?.toFixed(2) ?? "—"} yr</dd>
            </div>
            <div>
              <dt>Mezzanine WAL (paid principal)</dt>
              <dd>{wal("mezzPrincipal")?.toFixed(2) ?? "—"} yr</dd>
            </div>
          </dl>
          <div className="waterfall-status">
            {(
              [
                ["Senior interest", row.seniorInterest, row.seniorInterestDue],
                ["Mezzanine interest", row.mezzInterest, row.mezzInterestDue],
              ] as [string, number, number][]
            ).map(([label, paid, due]) => (
              <span
                key={label}
                className={
                  paid + 1e-6 >= due ? "paid" : paid > 0 ? "partial" : "unpaid"
                }
              >
                {label} · {money(paid)} / {money(due)}
              </span>
            ))}
          </div>
          <small>
            Shortfall this month · {money(row.shortfall)}. Remaining principal
            becomes due at final settlement.
          </small>
          <button
            onClick={() =>
              addNote(
                "Cash flow waterfall",
                `Month ${month}: collections ${money(row.collections)}, senior principal ${money(row.seniorPrincipal)}, mezzanine principal ${money(row.mezzPrincipal)}, shortfall ${money(row.shortfall)}. Annual default rate ${pct(config.defaultRate)}, recovery ${pct(config.recovery)}, delay ${config.delay} months.`,
              )
            }
          >
            Add findings to notes
          </button>
        </div>
      </div>
      <details className="studio-explanation">
        <summary>Scenario assumptions and limitations</summary>
        <p>
          Annual default and prepayment rates convert to monthly hazards. The
          timing control tilts default hazards across the term. Performing
          collateral amortizes evenly. Recoveries arrive after the selected
          delay.
        </p>
        <p>
          Cash pays fees, senior interest, senior principal, mezzanine interest,
          mezzanine principal, then equity. The reserve covers fee and
          senior-interest deficits and releases at final settlement. Unpaid
          interest is recorded as a shortfall and does not accrue. This
          illustrative cash sweep omits deal-specific triggers and legal terms.
        </p>
      </details>
    </section>
  );
}
