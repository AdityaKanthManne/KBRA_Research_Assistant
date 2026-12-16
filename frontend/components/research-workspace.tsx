"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  FileText,
  Search,
  Upload,
  GripVertical,
  Plus,
  Trash2,
  Download,
  ArrowRight,
} from "lucide-react";
import { BASE_PATH } from "@/lib/deployment";
import {
  researchFetch,
  parsePrices,
  compareModels,
  download,
  type Price,
  type Security,
  type Filing,
  type Note,
} from "@/lib/research";
import type { Fact } from "@/lib/api";
import Chart from "./chart";

const percent = (v: number | null) =>
  v === null ? "—" : (v * 100).toFixed(2) + "%";
const names = [
  "Revenue",
  "Operating income",
  "Net income",
  "Assets",
  "Liabilities",
  "Cash",
  "Operating cash flow",
  "Capital expenditures",
  "Interest expense",
  "Current assets",
  "Current liabilities",
];
const keys = [
  "revenue",
  "operating_income",
  "net_income",
  "assets",
  "liabilities",
  "cash",
  "operating_cash_flow",
  "capex",
  "interest_expense",
  "current_assets",
  "current_liabilities",
];
const initial: Note[] = [
  {
    id: "summary",
    title: "Investment thesis",
    body: "Write your investment thesis here.",
  },
  {
    id: "risk",
    title: "Credit risks",
    body: "Document liquidity, coverage and downside risks.",
  },
];
export default function ResearchWorkspace() {
  const raw = usePathname(),
    path =
      BASE_PATH && raw.startsWith(BASE_PATH)
        ? raw.slice(BASE_PATH.length)
        : raw;
  const section = path.startsWith("/models")
    ? "models"
    : path.startsWith("/report-builder")
      ? "report"
      : "research";
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<Security[]>([]),
    [symbol, setSymbol] = useState(""),
    [filing, setFiling] = useState<Filing | null>(null),
    [prices, setPrices] = useState<Price[]>([]),
    [bench, setBench] = useState<Price[]>([]);
  const [period, setPeriod] = useState<"annual" | "quarterly">("annual"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [lookback, setLookback] = useState(126),
    [risk, setRisk] = useState(1),
    [signalWindow, setSignalWindow] = useState(20),
    [notes, setNotes] = useState<Note[]>(initial),
    [title, setTitle] = useState("Investment research note"),
    [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("research-workspace-v1");
      if (saved) {
        const s = JSON.parse(saved);
        setNotes(s.notes || initial);
        setTitle(s.title || "Investment research note");
        setSymbol(s.symbol || "");
        setPrices(s.prices || []);
        setBench(s.bench || []);
        setFiling(s.filing || null);
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(
          "research-workspace-v1",
          JSON.stringify({ notes, title, symbol, prices, bench, filing }),
        );
      } catch {
        setError("Browser storage is full. Export your report before leaving.");
      }
  }, [ready, notes, title, symbol, prices, bench, filing]);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const search = () =>
    act(async () => {
      const q = encodeURIComponent(query.trim());
      const [issuers, securities] = await Promise.allSettled([
        researchFetch<Security[]>("/search?q=" + q),
        researchFetch<Security[]>("/market-search?q=" + q),
      ]);
      if (issuers.status === "rejected" && securities.status === "rejected")
        throw new Error(
          "Live research service unavailable. Configure the API or import data.",
        );
      const combined = [
        ...(issuers.status === "fulfilled" ? issuers.value : []),
        ...(securities.status === "fulfilled" ? securities.value : []),
      ];
      setResults(
        combined.filter(
          (v, i) => combined.findIndex((x) => x.ticker === v.ticker) === i,
        ),
      );
    });
  const load = (s: Security) =>
    act(async () => {
      setSymbol(s.ticker);
      setPrices([]);
      setBench([]);
      setResults([]);
      setFiling(null);
      if (s.cik) setFiling(await researchFetch<Filing>("/company/" + s.cik));
    });
  const market = () =>
    act(async () => {
      const [p, b] = await Promise.all([
        researchFetch<Price[]>("/prices/" + encodeURIComponent(symbol)),
        researchFetch<Price[]>("/prices/SPY"),
      ]);
      setPrices(p);
      setBench(b);
    });
  const importFiling = async (file: File | undefined) => {
    if (!file) return;
    try {
      const f = JSON.parse(await file.text()) as Filing;
      if (
        !f.name ||
        !Array.isArray(f.annual) ||
        !Array.isArray(f.quarterly) ||
        [...f.annual, ...f.quarterly].some(
          (v) => !v.metric || !Number.isFinite(v.value) || !v.end || !v.filed,
        )
      )
        throw new Error(
          "Invalid filing JSON. Provide name, annual and quarterly arrays of sourced financial facts.",
        );
      setFiling({ ...f, source: "User import" });
      setSymbol(f.cik || f.name);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const importFile = async (file: File | undefined, benchmark: boolean) => {
    if (!file) return;
    try {
      const rows = parsePrices(await file.text());
      benchmark ? setBench(rows) : setPrices(rows);
      if (!benchmark && !symbol)
        setSymbol(file.name.replace(/\.csv$/i, "").toUpperCase());
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  let models: ReturnType<typeof compareModels> = [],
    modelError = "";
  if (prices.length && bench.length)
    try {
      models = compareModels(
        prices,
        bench,
        Math.min(lookback, Math.min(prices.length, bench.length) - 25),
        risk,
        signalWindow,
      );
    } catch (e) {
      modelError = (e as Error).message;
    }
  const facts = filing?.[period] || [];
  const addFact = (f: Fact) => {
    setNotes((n) => [
      ...n,
      {
        id: crypto.randomUUID(),
        title: f.metric.replaceAll("_", " "),
        body: `${symbol} · ${f.end}: ${f.value.toLocaleString()} ${f.unit}. Filed ${f.filed}. Source: ${f.source_url || f.source}`,
      },
    ]);
  };
  const addModel = (m: (typeof models)[number]) =>
    setNotes((n) => [
      ...n,
      {
        id: crypto.randomUUID(),
        title: m.name + " analysis",
        body: `${symbol} | Annualized alpha ${percent(m.alpha)}, beta ${m.beta?.toFixed(2) ?? "—"}, annualized return ${percent(m.annualReturn)}, volatility ${percent(m.volatility)}. Lookback ${lookback} sessions. Benchmark: imported or SPY. Gross returns before costs.`,
      },
    ]);
  const move = (id: string, target: string) =>
    setNotes((n) => {
      const a = [...n],
        i = a.findIndex((x) => x.id === id),
        j = a.findIndex((x) => x.id === target);
      if (i < 0 || j < 0) return n;
      const [item] = a.splice(i, 1);
      a.splice(j, 0, item);
      return a;
    });
  const exportReport = () =>
    download(
      (title || "research").replace(/[^a-z0-9]+/gi, "-") + ".md",
      `# ${title}\n\nSecurity: ${symbol || "Unspecified"}\n\nProject by Aditya Kanth Manne · Independent KBRA application project\n\n` +
        notes.map((n) => `## ${n.title}\n\n${n.body}`).join("\n\n"),
      "text/markdown",
    );
  return (
    <div className="research-app">
      <header className="research-header">
        <Link href="/" className="research-brand">
          <img className="kbra-logo" src={`${BASE_PATH}/kbra.webp`} alt="KBRA" width={239} height={48} />
          <span className="research-brand-name">Credit Research Workbench<small>Aditya Kanth Manne · Application project</small></span>
        </Link>
        <nav>
          {[
            ["/", "Dashboard", BarChart3],
            ["/models", "Model lab", Activity],
            ["/report-builder", "Report builder", FileText],
          ].map(([href, label, Icon]) => {
            const I = Icon as typeof Activity;
            return (
              <Link
                key={String(href)}
                className={
                  (
                    section === "research"
                      ? href === "/"
                      : section === "models"
                        ? href === "/models"
                        : href === "/report-builder"
                  )
                    ? "current"
                    : ""
                }
                href={String(href)}
              >
                <I size={17} />
                {String(label)}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="research-main">
        <div className="research-kicker">INVESTMENT RESEARCH WORKSPACE</div>
        <h1>
          {section === "research"
            ? "Security dashboard"
            : section === "models"
              ? "Quantitative model lab"
              : "Research report builder"}
        </h1>
        <p className="research-sub">
          {section === "research"
            ? "Search companies, inspect filings and bring market prices into your research."
            : section === "models"
              ? "Compare strategies on aligned price history. Adjust the evaluation window and risk penalty."
              : "Arrange your notes, financial evidence and model findings into a shareable report."}
        </p>
        <aside className="project-credit" aria-label="About this project">
          <div className="project-credit-line" aria-hidden="true" />
          <div>
            <div className="project-credit-heading">About this project</div>
            <p>Created by <strong>Aditya Kanth Manne</strong> as an independent portfolio project in support of my application for the <strong>KBRA 2027 Summer Intern – Quantitative Modeling</strong> position in New York.</p>
            <p>An independent quantitative research platform for corporate financial analysis, credit risk modeling, financial forecasting, and reproducible research. Explore stock and ETF data, compare quantitative strategies, and assemble investment reports.</p>
            <p className="project-tagline">Quantitative research with transparent assumptions.</p>
          </div>
        </aside>
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {section === "research" && (
          <>
            <section className="research-card">
              <h2>Find a security</h2>
              <form
                className="research-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <input
                  placeholder="Company name or ticker"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  required
                />
                <button disabled={busy}>
                  <Search size={16} /> Search securities
                </button>
              </form>
              {results.map((s) => (
                <button
                  className="security-result"
                  key={s.cik || s.ticker}
                  onClick={() => void load(s)}
                >
                  {s.ticker} · {s.name} <ArrowRight size={15} />
                </button>
              ))}
              <small>
                Live search requires the research API. Search stocks and ETFs by
                name or ticker. SEC financial statements are available for
                reporting issuers.
              </small>
            </section>
            {symbol && (
              <section className="research-card">
                <div className="research-row">
                  <h2>
                    {filing?.name || symbol} · {symbol}
                  </h2>
                  <button onClick={() => void market()} disabled={busy}>
                    Load market prices
                  </button>
                </div>
                {filing && (
                  <>
                    <div className="research-row">
                      <h3>Financial statements</h3>
                      {(["annual", "quarterly"] as const).map((p) => (
                        <button
                          className={period === p ? "selected" : ""}
                          key={p}
                          onClick={() => setPeriod(p)}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Metric</th>
                            {[...new Set(facts.map((f) => f.end))]
                              .sort()
                              .slice(-5)
                              .map((d) => (
                                <th key={d}>{d}</th>
                              ))}
                          </tr>
                        </thead>
                        <tbody>
                          {keys.map((k, i) => (
                            <tr key={k}>
                              <td>{names[i]}</td>
                              {[...new Set(facts.map((f) => f.end))]
                                .sort()
                                .slice(-5)
                                .map((d) => {
                                  const f = facts.find(
                                    (f) => f.metric === k && f.end === d,
                                  );
                                  return (
                                    <td key={d}>
                                      {f ? (
                                        <button
                                          onClick={() => addFact(f)}
                                          title="Add sourced fact to report"
                                        >
                                          {(f.value / 1e6).toLocaleString()} +
                                        </button>
                                      ) : (
                                        "—"
                                      )}
                                    </td>
                                  );
                                })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <small>
                      USD millions. Select a value to add its filing reference
                      to the report.
                    </small>
                    <div className="research-metrics">
                      {[
                        [
                          "Interest coverage",
                          "operating_income",
                          "interest_expense",
                        ],
                        [
                          "Current ratio",
                          "current_assets",
                          "current_liabilities",
                        ],
                        ["Net margin", "net_income", "revenue"],
                        ["Liabilities / assets", "liabilities", "assets"],
                      ].map(([label, a, b]) => {
                        const numerator = facts
                            .filter((f) => f.metric === a)
                            .at(-1),
                          denominator = facts.find(
                            (f) => f.metric === b && f.end === numerator?.end,
                          );
                        return (
                          <div key={label}>
                            <small>{label}</small>
                            <strong>
                              {numerator && denominator && denominator.value > 0
                                ? label.includes("margin") ||
                                  label.includes("/ assets")
                                  ? percent(numerator.value / denominator.value)
                                  : (
                                      numerator.value / denominator.value
                                    ).toFixed(2) + "×"
                                : "—"}
                            </strong>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </section>
            )}
            <section className="research-card">
              <h2>Financial statement import</h2>
              <p>
                Alternatively import a filing JSON with name, cik, annual and
                quarterly arrays. Each fact needs metric, value, unit, end and
                filed. Include source_url for provenance.
              </p>
              <label className="upload-label">
                <Upload size={16} /> Import financial statements
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void importFiling(e.target.files?.[0])}
                />
              </label>
            </section>
            <section className="research-card">
              <h2>Price data</h2>
              <p>
                Import adjusted closing prices for any stock, ETF or investment.
                Supply the benchmark separately for alpha and beta.
              </p>
              <div className="research-row">
                {[false, true].map((b) => (
                  <label className="upload-label" key={String(b)}>
                    <Upload size={16} />
                    {b ? "Import benchmark CSV" : "Import investment CSV"}
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={(e) => void importFile(e.target.files?.[0], b)}
                    />
                  </label>
                ))}
              </div>
              <small>
                CSV columns: date, adjusted_close (or close). At least 60
                observations.
              </small>
              {prices.length > 0 && (
                <>
                  <Chart
                    data={prices.slice(-252)}
                    lines={["close"]}
                    kind="line"
                  />
                  <Link className="research-action" href="/models">
                    Compare models <ArrowRight size={16} />
                  </Link>
                </>
              )}
            </section>
          </>
        )}
        {section === "models" && (
          <section className="research-card">
            <h2>Strategy comparison · {symbol || "No investment loaded"}</h2>
            {!prices.length || !bench.length ? (
              <p>
                Load investment and benchmark prices on the dashboard first.{" "}
                <Link href="/">Open dashboard</Link>
              </p>
            ) : (
              <>
                <label className="slider-label">
                  Evaluation window · {lookback} sessions
                  <input
                    type="range"
                    min="30"
                    max={Math.min(
                      1000,
                      Math.min(prices.length, bench.length) - 25,
                    )}
                    value={Math.min(
                      lookback,
                      Math.min(prices.length, bench.length) - 25,
                    )}
                    onChange={(e) => setLookback(+e.target.value)}
                  />
                </label>
                <label className="slider-label">
                  Signal lookback · {signalWindow} sessions
                  <input
                    type="range"
                    min="5"
                    max="60"
                    value={signalWindow}
                    onChange={(e) => setSignalWindow(+e.target.value)}
                  />
                </label>
                <label className="slider-label">
                  Risk penalty · {risk.toFixed(1)}
                  <input
                    type="range"
                    min="0"
                    max="5"
                    step=".1"
                    value={risk}
                    onChange={(e) => setRisk(+e.target.value)}
                  />
                </label>
                {modelError && <p>{modelError}</p>}
                {models.length > 0 && (
                  <>
                    <Chart
                      data={models[0].points.map((p, i) => ({
                        date: p.date,
                        ...Object.fromEntries(
                          models.map((m) => [m.name, m.points[i].value]),
                        ),
                      }))}
                      lines={models.map((m) => m.name)}
                      kind="line"
                    />
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            {[
                              "Model",
                              "Alpha / yr",
                              "Beta",
                              "Return / yr",
                              "Volatility",
                              "Risk score",
                              "",
                            ].map((k) => (
                              <th key={k}>{k}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {models.map((m) => (
                            <tr key={m.name}>
                              <td>{m.name}</td>
                              <td>{percent(m.alpha)}</td>
                              <td>{m.beta?.toFixed(2) || "—"}</td>
                              <td>{percent(m.annualReturn)}</td>
                              <td>{percent(m.volatility)}</td>
                              <td>{percent(m.score)}</td>
                              <td>
                                <button onClick={() => addModel(m)}>
                                  Add note
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <small>
                      Alpha is annualized mean daily excess after benchmark beta
                      adjustment, with zero risk-free rate. Strategies use
                      prior-session signals, gross of costs. Risk score =
                      annualized return − penalty × volatility. In-sample
                      comparisons are exploratory.
                    </small>
                  </>
                )}
              </>
            )}
          </section>
        )}
        {section === "report" && (
          <section className="research-card">
            <label className="slider-label">
              Report title
              <input value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <p>Drag notes to reorder them, or use the move buttons.</p>
            {notes.map((n, i) => (
              <article
                className="note-card"
                key={n.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", n.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  move(e.dataTransfer.getData("text/plain"), n.id);
                }}
              >
                <div className="research-row">
                  <GripVertical size={17} />
                  <input
                    value={n.title}
                    aria-label="Note title"
                    onChange={(e) =>
                      setNotes((a) =>
                        a.map((x) =>
                          x.id === n.id ? { ...x, title: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <button
                    disabled={!i}
                    onClick={() => move(n.id, notes[i - 1].id)}
                  >
                    ↑
                  </button>
                  <button
                    disabled={i === notes.length - 1}
                    onClick={() => move(n.id, notes[i + 1].id)}
                  >
                    ↓
                  </button>
                  <button
                    onClick={() =>
                      setNotes((a) => a.filter((x) => x.id !== n.id))
                    }
                    aria-label="Delete note"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
                <textarea
                  value={n.body}
                  aria-label="Note content"
                  onChange={(e) =>
                    setNotes((a) =>
                      a.map((x) =>
                        x.id === n.id ? { ...x, body: e.target.value } : x,
                      ),
                    )
                  }
                />
              </article>
            ))}
            <div className="research-row">
              <button
                onClick={() =>
                  setNotes((n) => [
                    ...n,
                    { id: crypto.randomUUID(), title: "New note", body: "" },
                  ])
                }
              >
                <Plus size={16} /> Add note
              </button>
              <button onClick={exportReport}>
                <Download size={16} /> Export Markdown
              </button>
              <button onClick={() => window.print()}>Print / Save PDF</button>
            </div>
          </section>
        )}
        <footer>
          Independent application project by Aditya Kanth Manne. Not affiliated with or endorsed by KBRA. Data and notes are stored in this browser. Verify sources before making investment decisions.
        </footer>
      </main>
    </div>
  );
}
