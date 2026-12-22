"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  Search,
  Upload,
  GripVertical,
  Plus,
  Trash2,
  Download,
  ArrowRight,
} from "lucide-react";
import { BASE_PATH, STATIC_DEMO } from "@/lib/deployment";
import {
  researchFetch,
  parsePrices,
  compareModels,
  type Price,
  type Security,
  type Filing,
  type Note,
} from "@/lib/research";
import type { Fact } from "@/lib/api";
import Chart from "./chart";
import QuantLab from "./quant-lab";
import MonteCarloStudio from "./monte-carlo-studio";
import CreditStudio from "./credit-studio";
import WaterfallStudio from "./waterfall-studio";
import EconomicScenarioStudio from "./economic-scenario-studio";
import AlphaBuilder from "./alpha-builder";
import RegressionStudio from "./regression-studio";
import ModelArena from "./model-arena";
import HistoricalCreditStudio from "./historical-credit-studio";
import CreditCaseStudy from "./credit-case-study";
import MortgageResearchLab, {
  LAB_TABS,
  type LabTab,
} from "./mortgage-research-lab";
import { downloadWorkspacePage } from "@/lib/page-export";
import { downloadResearchReport } from "@/lib/research-report";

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
type ActivityEntry = { id: string; time: string; action: string };
const workflowLabels: Record<LabTab, string> = {
  Overview: "Research brief",
  Research: "Study design",
  Data: "Data & sources",
  Modeling: "Model evaluation",
  Simulation: "Stress simulation",
  "Structured finance": "Cash flow waterfall",
  Validation: "Validation checks",
  Experiments: "Experiment history",
  Reports: "Research reports",
  Reviewer: "Model review",
};
export default function ResearchWorkspace() {
  const [mode, setMode] = useState<"Presentation" | "Analyst" | "Researcher">(
    "Analyst",
  );
  const [labTab, setLabTab] = useState<LabTab>("Overview");
  const [collapsed, setCollapsed] = useState(false);
  const navigateLab = (tab: LabTab) => {
    setLabTab(tab);
    document
      .getElementById("mortgage-lab")
      ?.scrollIntoView({ behavior: "smooth" });
  };
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const record = (action: string) =>
    setActivity((a) =>
      [
        { id: crypto.randomUUID(), time: new Date().toISOString(), action },
        ...a,
      ].slice(0, 100),
    );
  const [preferencesReady, setPreferencesReady] = useState(false);
  useEffect(() => {
    try {
      const p = JSON.parse(
        localStorage.getItem("kbra-workspace-preferences") || "{}",
      );
      if (["Presentation", "Analyst", "Researcher"].includes(p.mode))
        setMode(p.mode);
      if (p.theme === "dark") setTheme("dark");
      if (p.reviewed === true) setReviewed(true);
      if (Array.isArray(p.activity)) setActivity(p.activity.slice(0, 100));
    } catch {}
    setPreferencesReady(true);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (preferencesReady) {
      try {
        localStorage.setItem(
          "kbra-workspace-preferences",
          JSON.stringify({ mode, theme, activity, reviewed }),
        );
      } catch {}
    }
  }, [mode, theme, activity, reviewed, preferencesReady]);
  const [waterfallStress, setWaterfallStress] = useState<{
    pd: number;
    lgd?: number;
    balance?: number;
    targetLoss?: number;
    run: number;
  } | null>(null);
  const raw = usePathname(),
    path =
      BASE_PATH && raw.startsWith(BASE_PATH)
        ? raw.slice(BASE_PATH.length)
        : raw;
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    const anchors: Record<string, string> = {
      "/models": "models",
      "/quant-lab": "quant-engine",
      "/report-builder": "notes",
    };
    const anchor = anchors[path.replace(/\/$/, "")];
    if (anchor) window.location.replace(BASE_PATH + "/#" + anchor);
  }, [path]);
  useEffect(() => {
    const revealLinkedTool = () => {
      const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      if (!target) return;
      let parent: HTMLElement | null = target;
      while (parent) {
        if (parent instanceof HTMLDetailsElement) parent.open = true;
        parent = parent.parentElement;
      }
    };
    revealLinkedTool();
    window.addEventListener("hashchange", revealLinkedTool);
    return () => window.removeEventListener("hashchange", revealLinkedTool);
  }, []);
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<Security[]>([]),
    [kind, setKind] = useState("all"),
    [selected, setSelected] = useState<Security | null>(null),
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
        setSelected(s.selected || null);
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(
          "research-workspace-v1",
          JSON.stringify({
            notes,
            title,
            symbol,
            prices,
            bench,
            filing,
            selected,
          }),
        );
      } catch {
        setError("Browser storage is full. Download the page before leaving.");
      }
  }, [ready, notes, title, symbol, prices, bench, filing, selected]);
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
      const tasks: Promise<Security[]>[] = [];
      if (kind === "all" || kind === "stock")
        tasks.push(researchFetch<Security[]>("/search?q=" + q));
      if (kind === "all" || kind === "stock" || kind === "etf")
        tasks.push(researchFetch<Security[]>("/market-search?q=" + q));
      if (query.trim().length >= 2 && !["stock", "etf"].includes(kind))
        tasks.push(
          researchFetch<Security[]>("/fixed-income?q=" + q + "&kind=" + kind),
        );
      const responses = await Promise.allSettled(tasks);
      if (responses.every((r) => r.status === "rejected"))
        throw new Error(
          "Live research service unavailable. Configure the API or import data.",
        );
      const combined = responses
        .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
        .filter((s) => kind !== "etf" || s.type === "ETF")
        .filter((s) => kind !== "stock" || !s.type || s.type === "EQUITY");
      setResults(
        combined.filter(
          (v, i) =>
            combined.findIndex(
              (x) => (x.id || x.ticker) === (v.id || v.ticker),
            ) === i,
        ),
      );
      if (responses.some((r) => r.status === "rejected"))
        setError(
          "Some data sources were unavailable. Results may be incomplete.",
        );
    });
  const load = (s: Security) =>
    act(async () => {
      setSymbol(s.ticker);
      setSelected(s);
      setPrices([]);
      setBench([]);
      setResults([]);
      setFiling(null);
      record("Selected " + s.name + " (" + s.ticker + ")");
      if (s.cik) {
        try {
          setFiling(await researchFetch<Filing>("/company/" + s.cik));
        } catch (e) {
          if (!(STATIC_DEMO && !process.env.NEXT_PUBLIC_RESEARCH_API_URL))
            throw e;
        }
      }
    });
  const market = () =>
    act(async () => {
      const [p, b] = await Promise.all([
        researchFetch<Price[]>("/prices/" + encodeURIComponent(symbol)),
        researchFetch<Price[]>("/prices/SPY"),
      ]);
      setPrices(p);
      setBench(b);
      record("Loaded " + symbol + " and SPY price histories");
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
      setSelected(null);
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
  const exportPage = async () => {
    if (!workspaceRef.current) return;
    setExporting(true);
    try {
      await downloadWorkspacePage(workspaceRef.current, symbol);
    } catch {
      setError("Page export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };
  return (
    <div className="research-app" ref={workspaceRef}>
      <header className="research-header">
        <a href="#mortgage-lab" className="research-brand" onClick={()=>setLabTab("Overview")}>
          <img
            className="kbra-logo"
            src={`${BASE_PATH}/kbra.webp`}
            alt="KBRA"
            width={239}
            height={48}
          />
          <span className="research-brand-name">
            Credit Research Workbench
            <small>Aditya Kanth Manne · Application project</small>
          </span>
        </a>

        <label className="header-mode">
          Workspace mode{" "}
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as typeof mode)}
          >
            <option>Presentation</option>
            <option>Analyst</option>
            <option>Researcher</option>
          </select>
        </label>
        <button
          className="page-download"
          onClick={() => void exportPage()}
          disabled={exporting}
          data-export-ignore
        >
          <Download size={17} />{" "}
          {exporting ? "Preparing…" : "Download entire page"}
        </button>
      </header>
      <nav
        className={
          "workspace-sidebar " + (collapsed ? "sidebar-collapsed" : "")
        }
        aria-label="Research navigation"
      >
        <button
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? "☰" : "☰ Research workspace"}
        </button>
        <div
          role="tablist"
          aria-label="Mortgage research workflow"
          aria-orientation="vertical"
          className="workflow-nav"
        >
          {(
            [
              ["Evidence", LAB_TABS.slice(0, 3)],
              ["Analysis", LAB_TABS.slice(3, 6)],
              ["Review", LAB_TABS.slice(6)],
            ] as const
          ).map(([group, tabs]) => (
            <div className="workflow-group" key={group}>
              {!collapsed && (
                <div className="workflow-group-label">{group}</div>
              )}
              {tabs.map((tab) => (
                <button
                  key={tab}
                  id={"workflow-" + tab.replaceAll(" ", "-")}
                  role="tab"
                  aria-selected={labTab === tab}
                  aria-label={workflowLabels[tab]}
                  tabIndex={labTab === tab ? 0 : -1}
                  aria-controls="mortgage-lab"
                  title={workflowLabels[tab]}
                  onClick={() => navigateLab(tab)}
                  onKeyDown={(e) => {
                    if (
                      !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)
                    )
                      return;
                    e.preventDefault();
                    const index = LAB_TABS.indexOf(tab);
                    const next =
                      LAB_TABS[
                        e.key === "Home"
                          ? 0
                          : e.key === "End"
                            ? LAB_TABS.length - 1
                            : (index +
                                (e.key === "ArrowDown" ? 1 : -1) +
                                LAB_TABS.length) %
                              LAB_TABS.length
                      ];
                    navigateLab(next);
                    document
                      .getElementById("workflow-" + next.replaceAll(" ", "-"))
                      ?.focus();
                  }}
                >
                  {collapsed
                    ? String(LAB_TABS.indexOf(tab) + 1).padStart(2, "0")
                    : workflowLabels[tab]}
                </button>
              ))}
            </div>
          ))}
        </div>
        <button
          title="Additional tools"
          onClick={() => {
            const panel = document.getElementById(
              "additional-tools",
            ) as HTMLDetailsElement | null;
            if (panel) {
              panel.open = true;
              panel.scrollIntoView({ behavior: "smooth" });
            }
          }}
        >
          {collapsed ? "+" : "Additional tools"}
        </button>
        <a href="#about-project" title="About">
          {collapsed ? "12" : "About"}
        </a>
      </nav>
      <main
        className={
          "research-main " + (collapsed ? "sidebar-collapsed-main" : "")
        }
      >
        <div className="studio-actions workspace-preferences">
          <button
            onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          >
            {theme === "light" ? "Dark mode" : "Light mode"}
          </button>
        </div>
        {mode === "Presentation" && (
          <p className="studio-explanation">
            The guided walkthrough uses your active research session.
          </p>
        )}
        {mode === "Researcher" && (
          <p className="studio-explanation">
            Researcher view · Inspect seeds, coefficients, holdout metrics and
            methodology in each studio. Results use the same calculations in
            every mode.
          </p>
        )}
        <MortgageResearchLab
          tab={labTab}
          setTab={setLabTab}
          presentation={mode === "Presentation"}
          onExitPresentation={() => setMode("Analyst")}
          onRun={record}
        />
        <aside
          id="about-project"
          className="project-credit"
          aria-label="About this project"
        >
          <div className="project-credit-line" aria-hidden="true" />
          <div>
            <div className="project-credit-heading">About this project</div>
            <p>
              Created by <strong>Aditya Kanth Manne</strong> as an independent
              portfolio project in support of my application for the{" "}
              <strong>KBRA 2027 Summer Intern – Quantitative Modeling</strong>{" "}
              position in New York.
            </p>
            <p>
              An independent quantitative research platform for corporate
              financial analysis, credit risk modeling, financial forecasting,
              and reproducible research. Explore stock and ETF data, compare
              quantitative strategies, and document investment research.
            </p>
            <p className="project-tagline">
              Quantitative research with transparent assumptions.
            </p>
          </div>
        </aside>
        {error && (
          <div className="error" role="alert">
            {error}
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        <details
          id="additional-tools"
          className="additional-tools studio-explanation"
        >
          <summary>Additional research tools</summary>
          <details className="studio-explanation">
            <summary>Previous mortgage case study</summary>
            <CreditCaseStudy
              applyToWaterfall={(pd, lgd, targetLoss) =>
                setWaterfallStress((s) => ({
                  pd,
                  lgd,
                  targetLoss,
                  balance: 500000000,
                  run: (s?.run || 0) + 1,
                }))
              }
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
              onRun={record}
              launchHistorical={() =>
                document
                  .getElementById("historical-credit")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            />
          </details>
          <section id="data" className="workspace-section">
            <h2 className="workspace-heading">01 · Load data</h2>
            {STATIC_DEMO && !process.env.NEXT_PUBLIC_RESEARCH_API_URL && (
              <div className="project-credit" role="note">
                <div className="project-credit-line" aria-hidden="true" />
                <div>
                  <strong>GitHub Pages data mode</strong>
                  <p>
                    US listings and selected bond identifiers come from
                    published snapshots. Treasury searches use live US Treasury
                    data. Price histories are available for selected symbols.
                    Other securities can be imported by CSV.
                  </p>
                </div>
              </div>
            )}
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
                  placeholder="Name, ticker or CUSIP"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  required
                />
                <select
                  aria-label="Asset class"
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                >
                  <option value="all">All assets</option>
                  <option value="stock">Stocks</option>
                  <option value="etf">ETFs</option>
                  <option value="corporate">Corporate bonds</option>
                  <option value="municipal">Municipal bonds</option>
                  <option value="government">Government bonds</option>
                  <option value="treasury">US Treasuries</option>
                </select>
                <button disabled={busy}>
                  <Search size={16} /> Search securities
                </button>
              </form>
              {results.map((s) => (
                <button
                  className="security-result"
                  key={s.id || s.cik || s.ticker}
                  onClick={() => void load(s)}
                >
                  {s.ticker} · {s.name}{" "}
                  {s.type && (
                    <small>
                      {s.type} {s.source ? "· " + s.source : ""}
                    </small>
                  )}{" "}
                  <ArrowRight size={15} />
                </button>
              ))}
              <small>
                Search stocks and ETFs by name or ticker, and bonds by issuer or
                identifier. Sources include SEC, Yahoo Finance, OpenFIGI and US
                Treasury Fiscal Data.
              </small>
            </section>
            {symbol && (
              <section className="research-card">
                <div className="research-row">
                  <h2>
                    {filing?.name || symbol} · {symbol}
                  </h2>
                  {!selected?.source && (
                    <button onClick={() => void market()} disabled={busy}>
                      Load market prices
                    </button>
                  )}
                </div>
                {selected?.source && (
                  <div>
                    <p>
                      Source: {selected.source}. Fixed-income identifiers are
                      reference data. Auction yields are not live
                      secondary-market quotes.
                    </p>
                    {Object.entries(selected.details || {})
                      .filter(([, v]) => v && v !== "null")
                      .map(([k, v]) => (
                        <p key={k}>
                          {k.replaceAll("_", " ")} · {v}
                        </p>
                      ))}
                    {selected.source_url && (
                      <a
                        href={selected.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        View source ↗
                      </a>
                    )}
                    <button
                      onClick={() =>
                        setNotes((n) => [
                          ...n,
                          {
                            id: crypto.randomUUID(),
                            title: selected.name,
                            body: `${selected.ticker} · ${selected.type}. Source: ${selected.source}. ${Object.entries(
                              selected.details || {},
                            )
                              .filter(([, v]) => v && v !== "null")
                              .map(([k, v]) => k + ": " + v)
                              .join("; ")}`,
                          },
                        ])
                      }
                    >
                      Add security to notes
                    </button>
                  </div>
                )}
                {STATIC_DEMO &&
                  !process.env.NEXT_PUBLIC_RESEARCH_API_URL &&
                  !selected?.source &&
                  !filing && (
                    <p>
                      Financial statements are available for issuers with
                      published SEC snapshots.{" "}
                      <a
                        href={
                          "https://www.sec.gov/edgar/search/#/q=" +
                          encodeURIComponent(symbol)
                        }
                        target="_blank"
                        rel="noreferrer"
                      >
                        Search SEC filings ↗
                      </a>
                    </p>
                  )}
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
                                          title="Add sourced fact to notes"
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
                      to your notes.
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
                  <small>
                    Price history through {prices.at(-1)?.date}
                    {STATIC_DEMO ? " · Published snapshot" : ""}
                  </small>
                  <Chart
                    data={prices.slice(-252)}
                    lines={["close"]}
                    kind="line"
                  />
                  <a className="research-action" href="#models">
                    Compare models <ArrowRight size={16} />
                  </a>
                </>
              )}
            </section>
          </section>
          <section id="models" className="workspace-section">
            <h2 className="workspace-heading">02 · Model lab</h2>
            <AlphaBuilder
              prices={prices}
              bench={bench}
              symbol={symbol}
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
            <ModelArena
              prices={prices}
              symbol={symbol}
              onRun={record}
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
            <div className="research-card">
              <h2>Strategy comparison · {symbol || "No investment loaded"}</h2>
              {!prices.length || !bench.length ? (
                <p>
                  Load investment and benchmark prices above to compare
                  strategies.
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
                        Alpha is annualized mean daily excess after benchmark
                        beta adjustment, with zero risk-free rate. Strategies
                        use prior-session signals, gross of costs. Risk score =
                        annualized return − penalty × volatility. In-sample
                        comparisons are exploratory.
                      </small>
                    </>
                  )}
                </>
              )}
            </div>
          </section>
          <section id="credit-studios" className="workspace-section">
            <h2 className="workspace-heading">03 · Credit research</h2>
            <HistoricalCreditStudio
              onRun={record}
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
            <CreditStudio
              onRun={record}
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
          </section>
          <section id="scenarios" className="workspace-section">
            <h2 className="workspace-heading">
              04 · Scenarios and simulations
            </h2>
            <EconomicScenarioStudio
              onRun={record}
              applyToWaterfall={(pd, lgd) =>
                setWaterfallStress((s) => ({ pd, lgd, run: (s?.run || 0) + 1 }))
              }
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
            <div id="simulations">
              <MonteCarloStudio
                onRun={record}
                symbol={symbol}
                loadedPrice={prices.at(-1)?.close}
                addNote={(title, body) =>
                  setNotes((a) => [
                    ...a,
                    { id: crypto.randomUUID(), title, body },
                  ])
                }
              />
            </div>
            <WaterfallStudio
              stress={waterfallStress}
              addNote={(title, body) =>
                setNotes((a) => [
                  ...a,
                  { id: crypto.randomUUID(), title, body },
                ])
              }
            />
          </section>
          <section id="validation" className="workspace-section">
            <h2 className="workspace-heading">05 · Model validation</h2>
            <RegressionStudio />
          </section>
          <section id="quant-engine" className="workspace-section">
            <h2 className="workspace-heading">
              06 · Additional research tools
            </h2>
            <QuantLab
              symbol={symbol}
              prices={prices}
              bench={bench}
              filing={filing}
              addNote={(n) => setNotes((a) => [...a, n])}
            />
          </section>
          <section id="notes" className="workspace-section">
            <h2 className="workspace-heading">04 · Research notes</h2>
            <div className="research-card">
              <label className="slider-label">
                Workspace title
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <p>Drag notes to reorder them, or use the move buttons.</p>
              {notes.map((n, i) => (
                <article
                  className="note-card"
                  key={n.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("text/plain", n.id)
                  }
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
                <button onClick={() => void exportPage()}>
                  <Download size={16} /> Download entire page
                </button>
                <button
                  onClick={() =>
                    void downloadResearchReport(title, symbol, notes).catch(
                      () => setError("PDF export failed. Try again."),
                    )
                  }
                >
                  <Download size={16} /> Download research report (PDF)
                </button>
              </div>
            </div>
          </section>
          <section id="governance" className="workspace-section">
            <h2 className="workspace-heading">Research governance</h2>
            <div className="research-card">
              <h2>Model cards</h2>
              {[
                [
                  "Historical logistic regression",
                  "Educational next-month card default classification",
                  "UCI 2005 card cohort · random 60/20/20 split",
                  "Single cohort, no out-of-time validation",
                  "historical-credit-worker.ts",
                ],
                [
                  "Geometric Brownian motion",
                  "Conditional price-path exploration",
                  "User assumptions · seeded simulation",
                  "Constant drift and volatility; no jumps",
                  "monte-carlo-worker.ts",
                ],
                [
                  "Portfolio credit simulation",
                  "Illustrative correlated loss stress",
                  "Hypothetical equal exposures · Gaussian factor",
                  "Fixed LGD and approximate conditional binomial defaults",
                  "portfolio-stress-worker.ts",
                ],
                [
                  "Cash flow waterfall",
                  "Illustrative payment priority analysis",
                  "User assumptions · monthly schedule",
                  "Simplified amortization and coverage tests",
                  "waterfall-studio.ts",
                ],
                [
                  "Alpha signal builder",
                  "Exploratory long/cash strategy testing",
                  "Loaded daily asset and benchmark prices",
                  "Holdout can be overfit; costs are simplified",
                  "alpha-builder.ts",
                ],
              ].map(([name, use, data, limit, file]) => (
                <details className="studio-explanation" key={name}>
                  <summary>{name} · v1</summary>
                  <p>Intended use · {use}</p>
                  <p>Data · {data}</p>
                  <p>Limitations · {limit}</p>
                  <p>
                    Validation · Educational diagnostics and browser tests.
                    Independent production validation required.
                  </p>
                  <p>
                    Reproduce by opening the corresponding studio and using the
                    recorded inputs and seed where applicable.
                  </p>
                  <a
                    href={`https://github.com/AdityaKanthManne/KBRA_Research_Assistant/blob/main/frontend/lib/${file}`}
                  >
                    Method implementation
                  </a>
                </details>
              ))}
              <h2>AI-assisted calculation review</h2>
              <p>
                The earlier convergence chart used the starting price as its
                analytical reference. For nonzero drift, the GBM expectation is
                S₀ × exp(μT). The chart now uses that expression and displays a
                sampling interval.
              </p>
              <p>
                Verification · Compare the simulated mean with the analytical
                expectation in the Monte Carlo studio. The interval is
                approximate and does not guarantee coverage.
              </p>
              <a href="#simulations">Inspect Monte Carlo validation</a>
              <button
                disabled={reviewed}
                onClick={() => {
                  setReviewed(true);
                  record("Analyst acknowledged GBM reference correction");
                }}
              >
                {reviewed ? "Review acknowledged" : "Acknowledge review"}
              </button>
            </div>
          </section>
          <section id="timeline" className="workspace-section">
            <h2 className="workspace-heading">05 · Research timeline</h2>
            <div className="research-card">
              <p>
                Research activity saved in this browser. Monte Carlo runs can be
                restored from the studio’s experiment history.
              </p>
              {activity.length ? (
                <ol className="activity-list">
                  {activity.map((entry) => (
                    <li key={entry.id}>
                      <time dateTime={entry.time}>
                        {new Date(entry.time).toLocaleString()}
                      </time>{" "}
                      · {entry.action}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>No recorded activity yet.</p>
              )}
              <button
                disabled={!activity.length}
                onClick={() => setActivity([])}
              >
                Clear timeline
              </button>
            </div>
          </section>
        </details>
        <footer>
          Independent application project by Aditya Kanth Manne. Not affiliated
          with or endorsed by KBRA. Data and notes are stored in this browser.
          Verify sources before making investment decisions.
        </footer>
      </main>
    </div>
  );
}
