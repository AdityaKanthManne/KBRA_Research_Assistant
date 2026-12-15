"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Command,
  FileText,
  FlaskConical,
  GitCompareArrows,
  History,
  Layers3,
  LayoutDashboard,
  LoaderCircle,
  Menu,
  Moon,
  Play,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
  ExternalLink,
  Info,
  Database,
} from "lucide-react";
import Chart from "./chart";
import { STATIC_DEMO, BASE_PATH } from "@/lib/deployment";
import {
  api,
  Company,
  CompanyOption,
  Fact,
  Run,
  Report,
  Scenario,
  money,
  pct,
  human,
} from "@/lib/api";

const nav = [
  { path: "/", name: "Overview", icon: LayoutDashboard },
  { path: "/companies", name: "Companies", icon: Building2 },
  { path: "/forecast", name: "Forecast Lab", icon: Activity },
  { path: "/credit", name: "Credit Lab", icon: ShieldCheck },
  { path: "/runs", name: "Research Runs", icon: History },
  { path: "/reports", name: "Reports", icon: FileText },
];
const baseScenarios: Scenario[] = [
  { name: "Base", pd: 0.04, lgd: 0.4, ead: 1000000 },
  { name: "Adverse", pd: 0.07, lgd: 0.5, ead: 1000000 },
  { name: "Severe", pd: 0.12, lgd: 0.6, ead: 1000000 },
];
const dateText = (s: string) =>
  new Date(s).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function Badge({
  children,
  tone = "green",
}: {
  children: React.ReactNode;
  tone?: "green" | "amber" | "neutral";
}) {
  return (
    <span className={`badge ${tone}`}>
      <span />
      {children}
    </span>
  );
}
function Empty({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <FlaskConical size={24} />
      </div>
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function SectionHead({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="section-head">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}
function Stat({
  label,
  value,
  note,
  icon: Icon = Activity,
}: {
  label: string;
  value: string;
  note: string;
  icon?: typeof Activity;
}) {
  return (
    <div className="stat-card">
      <div className="stat-label">
        {label}
        <Icon size={16} />
      </div>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}
function Limitations({ items }: { items: string[] }) {
  return (
    <div className="notice">
      <Info size={16} />
      <div>
        <strong>Research limitations</strong>
        <ul>
          {items.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
function RunTable({ runs, onOpen }: { runs: Run[]; onOpen: (r: Run) => void }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Research run</th>
            <th>Model</th>
            <th>Created</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {runs.map((r) => (
            <tr key={r.id}>
              <td>
                <button className="text-button" onClick={() => onOpen(r)}>
                  {r.id}
                  <small>{r.target}</small>
                </button>
              </td>
              <td>{human(r.model)}</td>
              <td>{dateText(r.created_at)}</td>
              <td>
                <Badge>Completed</Badge>
              </td>
              <td>
                <button
                  className="icon-button"
                  aria-label={`Open ${r.id}`}
                  onClick={() => onOpen(r)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Workbench() {
  const pathname = usePathname();
  const path =
    BASE_PATH && pathname.startsWith(BASE_PATH)
      ? pathname.slice(BASE_PATH.length) || "/"
      : pathname;
  const router = useRouter();
  const active = path.split("/")[1] || "overview";
  const [company, setCompany] = useState<Company | null>(null);
  const [runs, setRuns] = useState<Run[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dark, setDark] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [selectedRun, setSelectedRun] = useState<Run | null>(null);
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [options, setOptions] = useState<CompanyOption[]>([]);
  const [mode, setMode] = useState<"demo" | "live">("demo");
  const [asOf, setAsOf] = useState("2025-12-31");
  const [period, setPeriod] = useState("annual");
  const [inspect, setInspect] = useState<
    | (Fact & {
        calculation?: {
          name: string;
          numerator: Fact;
          denominator: Fact;
          result: number | null;
        };
      })
    | null
  >(null);
  const [range, setRange] = useState("1y");
  const [forecastConfig, setForecastConfig] = useState({
    symbol: "DEMO",
    model: "ridge",
    horizon: 5,
    lookback: 20,
    alpha: 1,
  });
  const [simConfig, setSimConfig] = useState({
    initial: 100,
    drift: 0.06,
    volatility: 0.22,
    days: 90,
    paths: 10000,
    seed: 42,
  });
  const [forecastTab, setForecastTab] = useState<"forecast" | "simulation">(
    "forecast",
  );
  const [forecastResult, setForecastResult] = useState<Run | null>(null);
  const [outdated, setOutdated] = useState(false);
  const [creditC, setCreditC] = useState(1);
  const [creditResult, setCreditResult] = useState<Run | null>(null);
  const [creditStale, setCreditStale] = useState(false);
  const [scenarios, setScenarios] = useState<Scenario[]>(baseScenarios);
  const [scenarioCell, setScenarioCell] = useState<Scenario | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [tour, setTour] = useState(false);
  const [reportRun, setReportRun] = useState("");
  const [reportMade, setReportMade] = useState<Report | null>(null);
  const refresh = useCallback(async () => {
    const [r, p] = await Promise.all([
      api<Run[]>("/runs"),
      api<Report[]>("/reports"),
    ]);
    setRuns(r);
    setReports(p);
  }, []);
  const loadCompany = useCallback(
    async (
      cik = "demo",
      dataMode: "demo" | "live" = "demo",
      date = "2025-12-31",
      freq = "annual",
    ) => {
      setError("");
      setLoading(true);
      try {
        setCompany(
          await api<Company>(
            `/companies/${encodeURIComponent(cik)}?mode=${dataMode}&as_of=${date}&period=${freq}`,
          ),
        );
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [],
  );
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    const ticker = path.split("/")[2];
    if (
      active === "companies" &&
      ticker &&
      ["DEMO", "HARB", "CEDR"].includes(ticker.toUpperCase())
    )
      loadCompany(ticker);
    else loadCompany();
  }, [refresh, loadCompany]); // initial fixture; navigation preserves chosen company
  useEffect(() => {
    const saved = localStorage.getItem("workbench-theme") === "dark";
    setDark(saved);
    document.documentElement.dataset.theme = saved ? "dark" : "light";
  }, []);
  useEffect(() => {
    if (!searchOpen) return;
    let live = true;
    const timer = setTimeout(() => {
      api<CompanyOption[]>(
        `/companies/search?q=${encodeURIComponent(query)}&mode=${mode}`,
      )
        .then((r) => {
          if (live) setOptions(r);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [query, mode, searchOpen]);
  useEffect(() => {
    if (!searchOpen && !inspect && !selectedRun) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector<HTMLElement>("[role=dialog]");
    const focusables = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]),a[href],input,select,summary,[tabindex="0"]',
        ) || [],
      );
    focusables()[0]?.focus();
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setInspect(null);
        setSelectedRun(null);
      }
      if (e.key === "Tab") {
        const elements = focusables(),
          first = elements[0],
          last = elements.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    return () => {
      document.removeEventListener("keydown", listener);
      previous?.focus();
    };
  }, [searchOpen, inspect, selectedRun]);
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
  const resourceClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    path: string,
  ) => {
    if (STATIC_DEMO) {
      event.preventDefault();
      void act(async () => {
        const { downloadResource } = await import("@/lib/browser-api");
        await downloadResource(path);
      });
    }
  };
  const latest = (metric: string) =>
    company?.facts
      .filter((f) => f.metric === metric)
      .sort((a, b) => b.end.localeCompare(a.end))[0];
  const prior = (metric: string) =>
    company?.facts
      .filter((f) => f.metric === metric)
      .sort((a, b) => b.end.localeCompare(a.end))[1];
  const val = (metric: string) => latest(metric)?.value;
  const ratio = (a: string, b: string) => {
    const fa = latest(a),
      fb = latest(b);
    return fa && fb && fa.end === fb.end && fb.value > 0
      ? fa.value / fb.value
      : null;
  };
  const revenue =
    company?.facts
      .filter((f) => f.metric === "revenue")
      .map((f) => ({ date: f.end, revenue: f.value / 1e6 })) || [];
  const priceRows = company?.prices || [];
  const lastPrice = priceRows.at(-1);
  const priceRange = priceRows.slice(
    -(
      { "1m": 22, "3m": 66, "6m": 126, "1y": 252, "3y": 756, "5y": 1260 }[
        range
      ] || 252
    ),
  );
  const credit = runs.find((r) => r.model === "logistic_regression");
  const modelRun = runs.find((r) => ["ridge", "naive"].includes(r.model));
  const open = (r: Run) => {
    setSelectedRun(r);
  };
  const doReport = (r: Run) =>
    act(async () => {
      const report = await api<Report>("/reports", { run_id: r.id });
      setReportMade(report);
      setSelectedRun(null);
      await refresh();
      router.push("/reports");
    });
  const runForecast = () =>
    act(async () => {
      const result = await api<Run>(
        forecastTab === "simulation" ? "/simulation/run" : "/forecast/run",
        forecastTab === "simulation" ? simConfig : forecastConfig,
      );
      setForecastResult(result);
      setOutdated(false);
      await refresh();
    });
  const runCredit = () =>
    act(async () => {
      setCreditResult(
        await api<Run>("/credit/train", { regularization: creditC, seed: 42 }),
      );
      setCreditStale(false);
      await refresh();
    });
  const changeForecast = (key: string, value: string | number) => {
    setForecastConfig((c) => ({ ...c, [key]: value }));
    setOutdated(true);
  };
  const changeSimulation = (key: string, value: number) => {
    setSimConfig((c) => ({ ...c, [key]: value }));
    setOutdated(true);
  };
  const duplicate = (r: Run) => {
    if (r.model === "expected_loss") {
      setScenarios(r.scenarios || baseScenarios);
      router.push("/credit");
    } else if (r.model === "logistic_regression") {
      setCreditC(Number(r.config.regularization || 1));
      setCreditStale(true);
      router.push("/credit");
    } else if (r.model === "gbm") {
      setSimConfig(r.config as typeof simConfig);
      setForecastTab("simulation");
      setOutdated(true);
      router.push("/forecast");
    } else {
      setForecastConfig(r.config as typeof forecastConfig);
      setForecastTab("forecast");
      setOutdated(true);
      router.push("/forecast");
    }
    setSelectedRun(null);
  };
  const paths: Record<
    string,
    { title: string; subtitle: string; kicker: string }
  > = {
    overview: {
      title: "Quantitative Research Overview",
      subtitle: "From financial data to a defensible research conclusion.",
      kicker: "YOUR RESEARCH, IN FOCUS",
    },
    companies: {
      title: "Company Research",
      subtitle: "Understand the business. Trace every number to its source.",
      kicker: "FUNDAMENTALS & PROVENANCE",
    },
    forecast: {
      title: "Forecast Lab",
      subtitle: "Test a hypothesis. Measure it against a simpler explanation.",
      kicker: "MODELING & SIMULATION",
    },
    credit: {
      title: "Credit Risk Lab",
      subtitle:
        "Understand probabilities, challenge assumptions, quantify loss.",
      kicker: "CREDIT & SCENARIO RESEARCH",
    },
    runs: {
      title: "Research Runs",
      subtitle: "Every experiment, preserved. Every conclusion, reproducible.",
      kicker: "THE RESEARCH RECORD",
    },
    reports: {
      title: "Research Reports",
      subtitle: "Turn a saved analysis into a clear, shareable research note.",
      kicker: "EVIDENCE, DOCUMENTED",
    },
    pitch: {
      title: "Built for rigorous research.",
      subtitle: "An independent portfolio project by Aditya Kanth Manne.",
      kicker: "THE THINKING BEHIND THE WORKBENCH",
    },
  };
  const heading = paths[active] || paths.overview;
  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? "open" : ""}`}>
        <Link href="/" className="brand" onClick={() => setMobile(false)}>
          <div className="brand-mark">
            <Layers3 size={22} />
          </div>
          <div>
            Credit Research<span>WORKBENCH</span>
          </div>
        </Link>
        <div className="workspace-label">RESEARCH WORKSPACE</div>
        <nav>
          {nav.map((n) => (
            <Link
              href={n.path}
              key={n.path}
              className={
                (
                  active === "overview"
                    ? n.path === "/"
                    : n.path === `/${active}`
                )
                  ? "nav-link active"
                  : "nav-link"
              }
              onClick={() => setMobile(false)}
            >
              <n.icon size={18} />
              <span>{n.name}</span>
              {n.path === "/runs" && runs.length > 0 && <em>{runs.length}</em>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-section">
          <span className="workspace-label">PROJECT</span>
          <Link
            href="/pitch"
            className={`nav-link ${active === "pitch" ? "active" : ""}`}
            onClick={() => setMobile(false)}
          >
            <BookOpen size={18} />
            Project & pitch
            <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="sidebar-bottom">
          <div className="research-note">
            <div className="small-label">
              <ShieldCheck size={15} />
              INDEPENDENT RESEARCH
            </div>
            <p>
              Transparent assumptions.
              <br />
              Reproducible results.
            </p>
            <Link href="/pitch">
              Explore the methodology <ArrowRight size={13} />
            </Link>
          </div>
          <div className="profile">
            <span className="avatar">AM</span>
            <div>
              Aditya Kanth Manne<small>Portfolio workspace</small>
            </div>
            <button
              className="icon-button"
              aria-label="Toggle dark mode"
              onClick={() => {
                const next = !dark;
                setDark(next);
                document.documentElement.dataset.theme = next
                  ? "dark"
                  : "light";
                localStorage.setItem(
                  "workbench-theme",
                  next ? "dark" : "light",
                );
              }}
            >
              {dark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              aria-label="Toggle navigation"
              onClick={() => setMobile(!mobile)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{active === "overview" ? "Overview" : heading.title}</b>
          </div>
          <div className="top-actions">
            <button
              className="search-trigger"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={15} />
              <span>Find a company...</span>
              <kbd>⌕</kbd>
            </button>
            <div className="data-status">
              <span />
              {company?.source === "SEC EDGAR"
                ? "SEC data / demo models"
                : "Synthetic · Dec 2025"}
            </div>
            <Link
              href="/runs"
              className="icon-button"
              aria-label="Research runs"
            >
              <History size={18} />
            </Link>
          </div>
        </header>
        <main>
          <div className="page-head">
            <div>
              <div className="eyebrow">{heading.kicker}</div>
              <h1>{heading.title}</h1>
              <p>{heading.subtitle}</p>
            </div>
            {active === "overview" ? (
              <button className="primary-button" onClick={() => setTour(!tour)}>
                <Play size={14} fill="currentColor" />
                Guided demo
              </button>
            ) : active === "runs" ? (
              <Link className="primary-button" href="/forecast">
                <Plus size={16} />
                New analysis
              </Link>
            ) : (
              <span className="head-index">
                RESEARCH /{" "}
                {String(Object.keys(paths).indexOf(active) + 1).padStart(
                  2,
                  "0",
                )}
              </span>
            )}
          </div>
          {STATIC_DEMO && (
            <div className="pages-notice">
              <span>
                <Database size={14} />
                <strong>Shareable browser demo</strong>
              </span>
              <span>
                Calculations run on your device. Saved runs stay in this
                browser; export reports to share. No API keys required.
              </span>
            </div>
          )}
          {error && (
            <div className="error" role="alert">
              <Info size={18} />
              <span>{error}</span>
              <button
                className="icon-button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {tour && (
            <section className="tour card">
              <SectionHead
                eyebrow="FIVE-MINUTE WALKTHROUGH"
                title="Follow the evidence."
              >
                <button
                  className="icon-button"
                  onClick={() => setTour(false)}
                  aria-label="Close guide"
                >
                  <X size={18} />
                </button>
              </SectionHead>
              <div className="tour-steps">
                {[
                  [
                    "/companies",
                    "01",
                    "Inspect a source",
                    "Open a financial metric and its provenance.",
                  ],
                  [
                    "/forecast",
                    "02",
                    "Test a forecast",
                    "Compare ridge with a naive baseline.",
                  ],
                  [
                    "/credit",
                    "03",
                    "Challenge the model",
                    "Train, inspect calibration, adjust stress.",
                  ],
                  [
                    "/reports",
                    "04",
                    "Share the evidence",
                    "Export a saved run as a research note.",
                  ],
                  [
                    "/pitch",
                    "05",
                    "See the context",
                    "Explore the project and research vision.",
                  ],
                ].map(([href, n, t, d]) => (
                  <Link href={href} key={n}>
                    <span>{n}</span>
                    <strong>{t}</strong>
                    <small>{d}</small>
                    <ArrowUpRight size={15} />
                  </Link>
                ))}
              </div>
            </section>
          )}
          {active === "overview" && (
            <>
              <section className="hero-banner">
                <div className="hero-copy">
                  <div className="small-label">
                    <span className="live-dot" />
                    THE RESEARCH STANDARD
                  </div>
                  <h2>
                    Conviction starts
                    <br />
                    with the evidence.
                  </h2>
                  <p>
                    A connected workspace for financial analysis, credit
                    modeling,
                    <br className="desktop-break" /> and research you can
                    explain.
                  </p>
                  <Link href="/credit">
                    Open Credit Lab <ArrowRight size={15} />
                  </Link>
                </div>
                <div className="hero-visual" aria-hidden="true">
                  <div className="orbital orbit-one" />
                  <div className="orbital orbit-two" />
                  <div className="orbital orbit-three" />
                  <div className="visual-axis" />
                  <span className="visual-tag tag-one">DATA</span>
                  <span className="visual-tag tag-two">MODEL</span>
                  <span className="visual-tag tag-three">INSIGHT</span>
                  <div className="visual-center">
                    <Layers3 size={42} strokeWidth={1} />
                  </div>
                  <span className="visual-caption">TRACEABLE BY DESIGN</span>
                </div>
                <span className="banner-number">01 — RESEARCH WORKBENCH</span>
              </section>
              <div className="context-line">
                <span>
                  <Database size={14} />
                  Demonstration workspace
                </span>
                <span>
                  {company?.source === "SEC EDGAR"
                    ? "SEC financials · synthetic model datasets · no live market prices"
                    : "Fictional companies · synthetic prices & loans · fixed seeds"}
                </span>
                <Link href="/pitch">
                  About this data <ArrowUpRight size={12} />
                </Link>
              </div>
              <div className="stat-grid">
                <Stat
                  label="Company research"
                  value={company?.ticker || company?.cik || "—"}
                  note={
                    lastPrice
                      ? `${money(lastPrice.close, 2)} · synthetic close, ${lastPrice.date}`
                      : company?.source === "SEC EDGAR"
                        ? "SEC financials · market price unavailable"
                        : "Loading synthetic company…"
                  }
                  icon={Building2}
                />
                <Stat
                  label="Estimated delinquency event"
                  value={
                    credit
                      ? pct(credit.metrics.mean_event_probability)
                      : "Not trained"
                  }
                  note={
                    credit
                      ? "12-month event · synthetic holdout"
                      : "Train a model in Credit Lab"
                  }
                  icon={ShieldCheck}
                />
                <Stat
                  label="Illustrative expected loss"
                  value={money(16000)}
                  note="Assumed PD 4% · LGD 40% · EAD $1m"
                  icon={SlidersHorizontal}
                />
                <Stat
                  label="Research runs"
                  value={String(runs.length).padStart(2, "0")}
                  note={
                    runs.length
                      ? "Saved with exact input snapshots"
                      : "Your first experiment starts here"
                  }
                  icon={FlaskConical}
                />
              </div>
              <div className="overview-grid">
                <section className="card">
                  <SectionHead
                    eyebrow="COMPANY SNAPSHOT"
                    title={company?.name || "Loading company…"}
                  >
                    <Link href="/companies" className="text-link">
                      Explore company
                      <ArrowUpRight size={14} />
                    </Link>
                  </SectionHead>
                  <div className="chart-head">
                    <div>
                      <span className="muted">
                        Annual revenue · USD millions
                      </span>
                      <strong>
                        {val("revenue") !== undefined
                          ? money(val("revenue")! / 1e6) + "m"
                          : "—"}
                        <span className="trend">
                          {prior("revenue") && latest("revenue")
                            ? `${latest("revenue")!.value >= prior("revenue")!.value ? "+" : ""}${pct(latest("revenue")!.value / prior("revenue")!.value - 1)}`
                            : ""}
                        </span>
                      </strong>
                    </div>
                    <Badge tone="neutral">
                      {company?.source === "SEC EDGAR"
                        ? "SEC financials"
                        : "Synthetic financials"}
                    </Badge>
                  </div>
                  <Chart data={revenue} lines={["revenue"]} height={220} />
                  <div className="card-foot">
                    <span>
                      {revenue[0]?.date} → {revenue.at(-1)?.date}
                    </span>
                    <span>Source: {company?.source}</span>
                  </div>
                </section>
                <section className="card">
                  <SectionHead
                    eyebrow="SCENARIO LENS"
                    title="How much could be lost?"
                  >
                    <Link
                      href="/credit"
                      className="icon-button"
                      aria-label="Open stress testing"
                    >
                      <ArrowUpRight size={18} />
                    </Link>
                  </SectionHead>
                  <p className="card-description">
                    Twelve-month expected loss under illustrative assumptions.
                    Separate from the delinquency model.
                  </p>
                  <div className="scenario-preview">
                    {baseScenarios.map((s, i) => (
                      <div key={s.name}>
                        <span>
                          {s.name}
                          <small>
                            PD {pct(s.pd)} · LGD {pct(s.lgd)}
                          </small>
                        </span>
                        <strong>{money(s.pd * s.lgd * s.ead)}</strong>
                        <div className="loss-track">
                          <span
                            style={{
                              width: `${((s.pd * s.lgd) / 0.072) * 100}%`,
                              background: ["#2a7367", "#b28a53", "#ad685a"][i],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="card-foot">
                    <span>Exposure: $1,000,000</span>
                    <Link href="/credit">
                      Adjust assumptions <ArrowRight size={12} />
                    </Link>
                  </div>
                </section>
              </div>
              <section className="card">
                <SectionHead
                  eyebrow="MODEL VALIDATION"
                  title="Does the model improve on the baseline?"
                >
                  <Link href="/forecast" className="text-link">
                    Open Forecast Lab <ArrowUpRight size={14} />
                  </Link>
                </SectionHead>
                {modelRun ? (
                  <>
                    <div className="metric-grid">
                      <div>
                        <span>Latest model</span>
                        <strong className="capitalize">
                          {human(modelRun.model)}
                        </strong>
                      </div>
                      <div>
                        <span>Model MAE / USD</span>
                        <strong>{money(modelRun.metrics.mae_usd, 2)}</strong>
                      </div>
                      <div>
                        <span>Naive baseline MAE / USD</span>
                        <strong>
                          {money(modelRun.metrics.baseline_mae_usd, 2)}
                        </strong>
                      </div>
                    </div>
                    <div className="card-foot">
                      <span>
                        Holdout: {modelRun.holdout_period?.join(" → ")}
                      </span>
                      <button
                        className="text-link"
                        onClick={() => open(modelRun)}
                      >
                        Inspect validation <ArrowRight size={13} />
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="card-description">
                    No forecast evaluated yet. Run an experiment to inspect
                    model error and naive baseline error on the same future
                    observations.
                  </p>
                )}
              </section>
              <section className="card recent">
                <SectionHead eyebrow="YOUR EXPERIMENTS" title="Recent research">
                  <Link className="text-link" href="/runs">
                    View all runs <ArrowRight size={14} />
                  </Link>
                </SectionHead>
                {runs.length ? (
                  <RunTable runs={runs.slice(0, 4)} onOpen={open} />
                ) : (
                  <div className="inline-empty">
                    <div>
                      <strong>A clear record starts with one question.</strong>
                      <p>
                        Run a model to save its configuration, data snapshot,
                        and results.
                      </p>
                    </div>
                    <Link className="secondary-button" href="/forecast">
                      Create first run <ArrowRight size={14} />
                    </Link>
                  </div>
                )}
              </section>
              <div className="bottom-insight">
                <ShieldCheck size={19} />
                <div>
                  <strong>Research quality is visible.</strong>
                  <span>
                    Inspect data sources, model assumptions, validation results,
                    and limitations at every step.
                  </span>
                </div>
                <Link href="/pitch">
                  Our approach <ArrowRight size={14} />
                </Link>
              </div>
            </>
          )}
          {active === "companies" && (
            <>
              <section className="card company-controls">
                <div>
                  <span className="eyebrow">DATA WORKSPACE</span>
                  <h2>{company?.name || "Select a company"}</h2>
                  <span className="muted">
                    {company?.ticker || company?.cik} ·{" "}
                    {company?.sector || "SEC issuer"} · {company?.source}
                  </span>
                </div>
                <div className="control-row">
                  <Field label="Provider">
                    <select
                      value={mode}
                      onChange={(e) =>
                        setMode(e.target.value as "demo" | "live")
                      }
                    >
                      <option value="demo">Synthetic demo</option>
                      <option value="live" disabled={STATIC_DEMO}>
                        Live SEC EDGAR
                        {STATIC_DEMO ? " · local server only" : ""}
                      </option>
                    </select>
                  </Field>
                  <Field label="Available as of">
                    <input
                      type="date"
                      value={asOf}
                      onChange={(e) => setAsOf(e.target.value)}
                    />
                  </Field>
                  <button
                    className="secondary-button"
                    onClick={() => setSearchOpen(true)}
                  >
                    <Search size={15} />
                    Select company
                  </button>
                  <button
                    className="secondary-button"
                    disabled={loading}
                    onClick={() =>
                      loadCompany(
                        mode === "live" && company?.source === "SEC EDGAR"
                          ? company.cik
                          : mode === "demo" && company?.source !== "SEC EDGAR"
                            ? company?.cik
                            : "demo",
                        mode,
                        asOf,
                        period,
                      )
                    }
                  >
                    Refresh
                  </button>
                </div>
              </section>
              {loading ? (
                <div className="loading-panel">
                  <LoaderCircle className="spin" />
                  Loading financial observations…
                </div>
              ) : (
                company && (
                  <>
                    <div className="stat-grid">
                      <Stat
                        label="Latest price"
                        value={
                          lastPrice ? money(lastPrice.close, 2) : "Unavailable"
                        }
                        note={
                          lastPrice
                            ? `Synthetic close · ${lastPrice.date}`
                            : "Live SEC has no market prices"
                        }
                      />
                      <Stat
                        label="Operating margin"
                        value={
                          ratio("operating_income", "revenue") !== null
                            ? pct(ratio("operating_income", "revenue")!)
                            : "Undefined"
                        }
                        note="Operating income / revenue"
                      />
                      <Stat
                        label="Interest coverage"
                        value={
                          ratio("operating_income", "interest_expense") !== null
                            ? `${ratio("operating_income", "interest_expense")!.toFixed(2)}×`
                            : "Undefined"
                        }
                        note="Operating income / interest expense"
                      />
                      <Stat
                        label="Free cash flow"
                        value={
                          val("operating_cash_flow") !== undefined &&
                          val("capex") !== undefined
                            ? money(val("operating_cash_flow")! - val("capex")!)
                            : "Unavailable"
                        }
                        note="Operating cash flow − capital expenditure"
                      />
                    </div>
                    {priceRows.length > 0 && (
                      <section className="card">
                        <SectionHead
                          eyebrow="MARKET SERIES / SYNTHETIC"
                          title="Price history"
                        >
                          <div className="segmented">
                            {["1m", "3m", "6m", "1y", "3y", "5y"].map((r) => (
                              <button
                                className={range === r ? "selected" : ""}
                                key={r}
                                onClick={() => setRange(r)}
                              >
                                {r.toUpperCase()}
                              </button>
                            ))}
                          </div>
                        </SectionHead>
                        <Chart
                          data={priceRange}
                          lines={["close"]}
                          height={300}
                        />
                        <p className="chart-note">
                          Synthetic business-day prices. No real issuer,
                          dividends, or splits. Not historical investment
                          performance.
                        </p>
                      </section>
                    )}
                    <section className="card">
                      <SectionHead
                        eyebrow="SOURCE-LEVEL EVIDENCE"
                        title="Financial statements"
                      >
                        <div className="segmented">
                          {["annual", "quarterly"].map((p) => (
                            <button
                              className={period === p ? "selected" : ""}
                              key={p}
                              onClick={() => {
                                setPeriod(p);
                                loadCompany(company.cik, mode, asOf, p);
                              }}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      </SectionHead>
                      <p className="card-description">
                        Select a reported value to inspect its concept,
                        reporting period, availability date, and source. USD
                        millions.
                      </p>
                      {!company.facts.length ? (
                        <Empty title="No observations available">
                          Try an annual period or a later analysis date. Missing
                          values are never filled with zero.
                        </Empty>
                      ) : (
                        <div className="table-scroll">
                          <table>
                            <thead>
                              <tr>
                                <th>Financial metric</th>
                                {Array.from(
                                  new Set(company.facts.map((f) => f.end)),
                                )
                                  .sort()
                                  .slice(-5)
                                  .map((year) => (
                                    <th key={year}>{year}</th>
                                  ))}
                              </tr>
                            </thead>
                            <tbody>
                              {Array.from(
                                new Set(company.facts.map((f) => f.metric)),
                              ).map((metric) => (
                                <tr key={metric}>
                                  <td className="capitalize">
                                    {human(metric)}
                                  </td>
                                  {Array.from(
                                    new Set(company.facts.map((f) => f.end)),
                                  )
                                    .sort()
                                    .slice(-5)
                                    .map((year) => {
                                      const f = company.facts.find(
                                        (f) =>
                                          f.metric === metric && f.end === year,
                                      );
                                      return (
                                        <td key={year}>
                                          {f ? (
                                            <button
                                              className="metric-button"
                                              onClick={() => setInspect(f)}
                                            >
                                              {(f.value / 1e6).toLocaleString(
                                                "en-US",
                                                { maximumFractionDigits: 1 },
                                              )}
                                              <ExternalLink size={11} />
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
                      )}
                    </section>
                    <section className="card">
                      <SectionHead
                        eyebrow="TRANSPARENT CALCULATIONS"
                        title="Credit indicators"
                      />
                      <div className="ratio-grid">
                        {[
                          ["Net margin", "net_income", "revenue"],
                          ["Debt / assets", "debt", "assets"],
                          [
                            "Current ratio",
                            "current_assets",
                            "current_liabilities",
                          ],
                          [
                            "Interest coverage",
                            "operating_income",
                            "interest_expense",
                          ],
                        ].map(([name, a, b]) => (
                          <button
                            className="ratio-item"
                            key={name}
                            disabled={!latest(a) || !latest(b)}
                            onClick={() => {
                              const numerator = latest(a),
                                denominator = latest(b);
                              if (numerator && denominator)
                                setInspect({
                                  ...numerator,
                                  calculation: {
                                    name,
                                    numerator,
                                    denominator,
                                    result: ratio(a, b),
                                  },
                                });
                            }}
                          >
                            <span>{name}</span>
                            <strong>
                              {ratio(a, b) === null
                                ? "Undefined"
                                : name.includes("margin") ||
                                    name.includes("assets")
                                  ? pct(ratio(a, b)!)
                                  : `${ratio(a, b)!.toFixed(2)}×`}
                            </strong>
                            <small>
                              {human(a)} / {human(b)}
                              <br />
                              {ratio(a, b) === null
                                ? "Missing input or nonpositive denominator"
                                : "Click to inspect the formula and both sourced inputs."}
                            </small>
                          </button>
                        ))}
                      </div>
                      <p className="chart-note">
                        Ratios require matching reporting periods and positive
                        denominators. Live aggregate debt is intentionally
                        unavailable until issuer-specific components are
                        reconciled.
                      </p>
                    </section>
                  </>
                )
              )}
            </>
          )}
          {active === "forecast" && (
            <>
              <div className="lab-tabs">
                <button
                  className={forecastTab === "forecast" ? "selected" : ""}
                  onClick={() => {
                    setForecastTab("forecast");
                    setOutdated(true);
                  }}
                >
                  <Activity size={16} />
                  Return forecasting
                </button>
                <button
                  className={forecastTab === "simulation" ? "selected" : ""}
                  onClick={() => {
                    setForecastTab("simulation");
                    setOutdated(true);
                  }}
                >
                  <FlaskConical size={16} />
                  Monte Carlo simulation
                </button>
              </div>
              <div className="lab-grid">
                <section className="card config-panel">
                  <SectionHead
                    eyebrow="EXPERIMENT CONFIGURATION"
                    title={
                      forecastTab === "forecast"
                        ? "Define the forecast"
                        : "Define the simulation"
                    }
                  />
                  {forecastTab === "forecast" ? (
                    <>
                      <Field label="Company">
                        <select
                          value={forecastConfig.symbol}
                          onChange={(e) =>
                            changeForecast("symbol", e.target.value)
                          }
                        >
                          <option value="DEMO">
                            Northstar Industrial · DEMO
                          </option>
                          <option value="HARB">
                            Harbor Technologies · HARB
                          </option>
                          <option value="CEDR">Cedar Consumer · CEDR</option>
                        </select>
                      </Field>
                      <Field label="Model">
                        <select
                          value={forecastConfig.model}
                          onChange={(e) =>
                            changeForecast("model", e.target.value)
                          }
                        >
                          <option value="ridge">Ridge regression</option>
                          <option value="naive">
                            Naive · last observed price
                          </option>
                        </select>
                      </Field>
                      <Field
                        label="Forecast horizon · trading days"
                        hint="Evaluation targets do not overlap."
                      >
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={forecastConfig.horizon}
                          onChange={(e) =>
                            changeForecast("horizon", +e.target.value)
                          }
                        />
                      </Field>
                      <Field label="Feature lookback · trading days">
                        <input
                          type="number"
                          min={5}
                          max={120}
                          value={forecastConfig.lookback}
                          onChange={(e) =>
                            changeForecast("lookback", +e.target.value)
                          }
                        />
                      </Field>
                      <Field label="Ridge regularization α">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={forecastConfig.alpha}
                          onChange={(e) =>
                            changeForecast("alpha", +e.target.value)
                          }
                        />
                      </Field>
                      <div className="config-note">
                        <Check size={14} />
                        Lagged return, momentum, volatility
                        <br />
                        <Check size={14} />
                        Final 20% chronological holdout
                        <br />
                        <Check size={14} />
                        Identical naive comparison
                      </div>
                    </>
                  ) : (
                    <>
                      {[
                        ["initial", "Initial price · USD", 1, 10000000, 1],
                        ["drift", "Annual drift · fraction", -1, 1, 0.01],
                        [
                          "volatility",
                          "Annual volatility · fraction",
                          0,
                          2,
                          0.01,
                        ],
                        ["days", "Horizon · trading days", 1, 252, 1],
                        ["paths", "Simulation paths", 100, 10000, 100],
                        ["seed", "Random seed", 0, 4294967295, 1],
                      ].map(([key, label, min, max, step]) => (
                        <Field key={String(key)} label={String(label)}>
                          <input
                            type="number"
                            min={Number(min)}
                            max={Number(max)}
                            step={Number(step)}
                            value={simConfig[key as keyof typeof simConfig]}
                            onChange={(e) =>
                              changeSimulation(String(key), +e.target.value)
                            }
                          />
                        </Field>
                      ))}
                      <div className="config-note">
                        Geometric Brownian motion
                        <br />
                        252 trading days / year · fixed seed
                      </div>
                    </>
                  )}
                  <button
                    className="primary-button full-width"
                    disabled={busy}
                    onClick={runForecast}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" size={16} />
                    ) : (
                      <Play size={15} />
                    )}{" "}
                    {busy ? "Running & saving…" : "Run analysis"}
                  </button>
                  <small className="muted">
                    Every execution creates a new saved research run
                    {STATIC_DEMO ? " in this browser" : ""}.
                  </small>
                </section>
                <div className="lab-results">
                  {forecastResult ? (
                    <>
                      {outdated && (
                        <div className="warning">
                          Configuration changed. These are saved results from{" "}
                          {forecastResult.id}; rerun to update.
                        </div>
                      )}
                      <Result run={forecastResult} />
                      <div className="result-actions">
                        <button
                          className="secondary-button"
                          onClick={() => open(forecastResult)}
                        >
                          Inspect saved run <ArrowUpRight size={14} />
                        </button>
                        <button
                          className="primary-button"
                          disabled={busy}
                          onClick={() => doReport(forecastResult)}
                        >
                          <FileText size={15} />
                          Generate report
                        </button>
                      </div>
                    </>
                  ) : (
                    <section className="card">
                      <Empty title="A hypothesis is a starting point.">
                        Configure an experiment, then run it to see calculated
                        results, a baseline comparison, and the assumptions
                        behind them.
                      </Empty>
                      <div className="method-preview">
                        <span>
                          01<span>Configure</span>
                        </span>
                        <ArrowRight size={15} />
                        <span>
                          02<span>Evaluate</span>
                        </span>
                        <ArrowRight size={15} />
                        <span>
                          03<span>Document</span>
                        </span>
                      </div>
                    </section>
                  )}
                </div>
              </div>
            </>
          )}
          {active === "credit" && (
            <>
              <div className="notice neutral">
                <ShieldCheck size={19} />
                <div>
                  <strong>Two distinct research questions.</strong>
                  <p>
                    The model estimates 12-month 90+ day delinquency. The loss
                    calculator uses a separately assumed default probability. No
                    official credit rating is assigned.
                  </p>
                </div>
              </div>
              <div className="lab-grid">
                <section className="card config-panel">
                  <SectionHead
                    eyebrow="LOAN EVENT MODEL"
                    title="Probability, with context"
                  />
                  <Badge tone="amber">Synthetic loan histories</Badge>
                  <p className="card-description">
                    1,800 unique loans with monthly follow-up. Baseline LTV,
                    DTI, credit score, loan age, and interest rate.
                  </p>
                  <Field
                    label="Logistic regularization C"
                    hint="Inverse penalty strength · 0.01 to 100"
                  >
                    <input
                      type="number"
                      value={creditC}
                      min={0.01}
                      max={100}
                      step={0.1}
                      onChange={(e) => {
                        setCreditC(+e.target.value);
                        setCreditStale(true);
                      }}
                    />
                  </Field>
                  <div className="timeline">
                    <div>
                      <span />
                      Training baselines<strong>2015–2019</strong>
                      <small>All outcome windows end before 2021</small>
                    </div>
                    <div>
                      <span />
                      Purged gap<strong>2020</strong>
                      <small>No overlapping target windows</small>
                    </div>
                    <div>
                      <span />
                      Holdout baselines<strong>2021–2023</strong>
                      <small>Unique loans · 12-month outcomes</small>
                    </div>
                  </div>
                  <button
                    className="primary-button full-width"
                    disabled={busy}
                    onClick={runCredit}
                  >
                    {busy ? (
                      <LoaderCircle className="spin" size={15} />
                    ) : (
                      <Play size={15} />
                    )}{" "}
                    {busy ? "Training & saving…" : "Train credit model"}
                  </button>
                  <p className="chart-note">
                    Prepayments and incomplete negative follow-up are censored.
                    All preprocessing is fitted on training loans.
                  </p>
                </section>
                <div className="lab-results">
                  {creditResult ? (
                    <>
                      {creditStale && (
                        <div className="warning">
                          Parameters changed. Rerun to evaluate the new
                          configuration.
                        </div>
                      )}
                      <Result run={creditResult} />
                      <div className="result-actions">
                        <button
                          className="secondary-button"
                          onClick={() => open(creditResult)}
                        >
                          Inspect saved run <ArrowUpRight size={14} />
                        </button>
                        <button
                          className="primary-button"
                          disabled={busy}
                          onClick={() => doReport(creditResult)}
                        >
                          <FileText size={15} />
                          Generate report
                        </button>
                      </div>
                    </>
                  ) : (
                    <section className="card">
                      <Empty title="Look beyond a single probability.">
                        Train the event model to inspect ROC AUC, Brier score,
                        observed event rates, and the calibration curve on
                        future, unseen loans.
                      </Empty>
                      <div className="credit-principles">
                        <div>
                          <ShieldCheck size={19} />
                          <strong>Time-aware</strong>
                          <span>Past outcomes, future evaluation</span>
                        </div>
                        <div>
                          <GitCompareArrows size={19} />
                          <strong>Calibrated view</strong>
                          <span>Predictions against observations</span>
                        </div>
                        <div>
                          <Database size={19} />
                          <strong>Reproducible</strong>
                          <span>Exact snapshots, seed, configuration</span>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              </div>
              <section className="card stress-studio">
                <SectionHead
                  eyebrow="STRESS TESTING STUDIO"
                  title="Challenge the assumptions."
                >
                  <button
                    className="primary-button"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        const r = await api<Run>("/credit/stress", {
                          scenarios: scenarios.map(
                            ({ name, pd, lgd, ead }) => ({
                              name,
                              pd,
                              lgd,
                              ead,
                            }),
                          ),
                        });
                        await refresh();
                        open(r);
                      })
                    }
                  >
                    <Plus size={15} />
                    Save scenario run
                  </button>
                </SectionHead>
                <p className="card-description">
                  EL = PD × LGD × EAD. All inputs below are illustrative
                  12-month assumptions. Slider changes recalculate instantly;
                  save to preserve a snapshot.
                </p>
                <div className="scenario-grid">
                  {scenarios.map((s, i) => (
                    <div className={`scenario-card scenario-${i}`} key={i}>
                      <Field label="Scenario name">
                        <input
                          value={s.name}
                          maxLength={60}
                          onChange={(e) =>
                            setScenarios((v) =>
                              v.map((a, j) =>
                                j === i ? { ...a, name: e.target.value } : a,
                              ),
                            )
                          }
                        />
                      </Field>
                      <div className="loss-value">
                        <small>EXPECTED LOSS / 12 MONTHS</small>
                        <strong>{money(s.pd * s.lgd * s.ead)}</strong>
                        <span>
                          {i === 0
                            ? "Reference assumption"
                            : `${money(s.pd * s.lgd * s.ead - scenarios[0].pd * scenarios[0].lgd * scenarios[0].ead)} vs base`}
                        </span>
                      </div>
                      <Field label={`Assumed PD · ${pct(s.pd)}`}>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.005}
                          value={s.pd}
                          onChange={(e) =>
                            setScenarios((v) =>
                              v.map((a, j) =>
                                j === i ? { ...a, pd: +e.target.value } : a,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label={`Loss given default · ${pct(s.lgd)}`}>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={s.lgd}
                          onChange={(e) =>
                            setScenarios((v) =>
                              v.map((a, j) =>
                                j === i ? { ...a, lgd: +e.target.value } : a,
                              ),
                            )
                          }
                        />
                      </Field>
                      <Field label="Exposure at default · USD">
                        <input
                          type="number"
                          min={0}
                          max={1e12}
                          value={s.ead}
                          onChange={(e) =>
                            setScenarios((v) =>
                              v.map((a, j) =>
                                j === i
                                  ? {
                                      ...a,
                                      ead: Math.max(
                                        0,
                                        Math.min(1e12, +e.target.value),
                                      ),
                                    }
                                  : a,
                              ),
                            )
                          }
                        />
                      </Field>
                    </div>
                  ))}
                </div>
                <div className="sensitivity">
                  <div>
                    <span className="eyebrow">TWO-DIMENSIONAL SENSITIVITY</span>
                    <h3>Where probability meets severity.</h3>
                    <p>
                      Expected loss at {money(scenarios[0].ead)} exposure.
                      <br />
                      Columns: assumed PD. Rows: assumed LGD.
                      <br />
                      Select a cell to inspect its calculation.
                    </p>
                    {scenarioCell && (
                      <div className="formula-callout">
                        {pct(scenarioCell.pd)} × {pct(scenarioCell.lgd)} ×{" "}
                        {money(scenarioCell.ead)}
                        <strong>
                          ={" "}
                          {money(
                            scenarioCell.pd *
                              scenarioCell.lgd *
                              scenarioCell.ead,
                          )}
                        </strong>
                      </div>
                    )}
                  </div>
                  <div className="heatmap-scroll">
                    <table className="heatmap">
                      <thead>
                        <tr>
                          <th>LGD / PD</th>
                          {[0.02, 0.04, 0.07, 0.12, 0.2].map((p) => (
                            <th key={p}>{pct(p)}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {[0.2, 0.4, 0.5, 0.6, 0.8].map((l) => (
                          <tr key={l}>
                            <th>{pct(l)}</th>
                            {[0.02, 0.04, 0.07, 0.12, 0.2].map((p) => (
                              <td key={p}>
                                <button
                                  style={{
                                    background: `rgba(42,115,103,${0.08 + p * l * 3})`,
                                  }}
                                  onClick={() =>
                                    setScenarioCell({
                                      name: "Sensitivity",
                                      pd: p,
                                      lgd: l,
                                      ead: scenarios[0].ead,
                                    })
                                  }
                                  aria-label={`PD ${pct(p)}, LGD ${pct(l)}, expected loss ${money(p * l * scenarios[0].ead)}`}
                                >
                                  {money(p * l * scenarios[0].ead)}
                                </button>
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            </>
          )}
          {active === "runs" && (
            <>
              <div className="context-line">
                <span>
                  <Database size={15} />
                  {runs.length} saved experiments
                </span>
                <span>
                  Immutable results · SHA-256 data snapshots · source
                  fingerprints
                </span>
              </div>
              {runs.length ? (
                <>
                  <section className="card">
                    <SectionHead title="The experiment record">
                      <button
                        className="secondary-button"
                        disabled={compare.length !== 2}
                        onClick={() => {
                          const el = document.getElementById("comparison");
                          el?.scrollIntoView({ behavior: "smooth" });
                        }}
                      >
                        <GitCompareArrows size={15} />
                        Compare {compare.length}/2
                      </button>
                    </SectionHead>
                    <div className="compare-picker">
                      {runs.map((r) => (
                        <label key={r.id}>
                          <input
                            type="checkbox"
                            checked={compare.includes(r.id)}
                            disabled={
                              !compare.includes(r.id) && compare.length >= 2
                            }
                            onChange={(e) =>
                              setCompare((v) =>
                                e.target.checked
                                  ? [...v, r.id]
                                  : v.filter((id) => id !== r.id),
                              )
                            }
                          />
                          {r.id}
                          <small>{human(r.model)}</small>
                        </label>
                      ))}
                    </div>
                    <RunTable runs={runs} onOpen={open} />
                  </section>
                  {compare.length === 2 && (
                    <section className="card" id="comparison">
                      <SectionHead title="Side-by-side comparison" />
                      <div className="comparison-grid">
                        {compare.map((id) => {
                          const r = runs.find((r) => r.id === id)!;
                          return (
                            <div key={id}>
                              <h3>{id}</h3>
                              <Badge tone="neutral">{human(r.model)}</Badge>
                              <p className="muted">{r.target}</p>
                              <Metrics run={r} />
                              <details>
                                <summary>Configuration</summary>
                                <pre>{JSON.stringify(r.config, null, 2)}</pre>
                              </details>
                            </div>
                          );
                        })}
                      </div>
                      <p className="chart-note">
                        Compare performance only when targets, input snapshots,
                        and evaluation periods match.
                      </p>
                    </section>
                  )}
                </>
              ) : (
                <section className="card">
                  <Empty title="No experiments yet.">
                    Run an analysis in Forecast Lab or Credit Lab. Each
                    execution saves a new immutable record.
                  </Empty>
                </section>
              )}
            </>
          )}
          {active === "reports" && (
            <>
              <div className="lab-grid">
                <section className="card config-panel">
                  <SectionHead
                    eyebrow="RESEARCH NOTE"
                    title="Publish the evidence"
                  />
                  <p className="card-description">
                    Create a PDF and HTML report directly from an immutable
                    saved run.
                  </p>
                  <Field label="Saved research run">
                    <select
                      value={reportRun}
                      onChange={(e) => setReportRun(e.target.value)}
                    >
                      <option value="">Select a run…</option>
                      {runs.map((r) => (
                        <option key={r.id} value={r.id}>
                          {human(r.model)} · {r.id}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    className="primary-button full-width"
                    disabled={!reportRun || busy}
                    onClick={() => {
                      const r = runs.find((r) => r.id === reportRun);
                      if (r) doReport(r);
                    }}
                  >
                    <FileText size={15} />
                    {busy ? "Generating…" : "Generate report"}
                  </button>
                  <div className="config-note">
                    Included in every research note:
                    <br />• Actual stored metrics and configuration
                    <br />• Data provenance and snapshot hash
                    <br />• Assumptions and limitations
                    <br />• Reproducibility appendix
                  </div>
                </section>
                <section className="card">
                  <SectionHead
                    eyebrow="DOCUMENT LIBRARY"
                    title="Research, ready to share"
                  />
                  {reportMade && (
                    <div className="success">
                      <Check size={16} />
                      Report created from {reportMade.run_id}.
                    </div>
                  )}
                  {reports.length ? (
                    <div className="report-list">
                      {reports.map((r) => (
                        <div key={r.id}>
                          <div className="report-icon">
                            <FileText size={24} />
                          </div>
                          <div>
                            <strong>Quantitative Research Note</strong>
                            <small>
                              {r.run_id}
                              <br />
                              {r.created_at ? dateText(r.created_at) : ""}
                            </small>
                          </div>
                          <div className="report-links">
                            <a
                              className="secondary-button"
                              href={
                                STATIC_DEMO
                                  ? "#download"
                                  : `/api/reports/${r.id}/pdf`
                              }
                              onClick={(event) =>
                                resourceClick(event, `/api/reports/${r.id}/pdf`)
                              }
                              target="_blank"
                              rel="noreferrer"
                            >
                              <ArrowDownToLine size={14} />
                              PDF
                            </a>
                            <a
                              className="text-link"
                              href={
                                STATIC_DEMO
                                  ? "#download"
                                  : `/api/reports/${r.id}/html`
                              }
                              onClick={(event) =>
                                resourceClick(
                                  event,
                                  `/api/reports/${r.id}/html`,
                                )
                              }
                              target="_blank"
                              rel="noreferrer"
                            >
                              HTML <ArrowUpRight size={13} />
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Empty title="Your next conclusion belongs here.">
                      Generate a report after running an experiment. Downloads
                      include actual saved results and model limitations.
                    </Empty>
                  )}
                </section>
              </div>
            </>
          )}
          {active === "pitch" && (
            <>
              <section className="pitch-hero card">
                <Badge tone="neutral">Independent portfolio project</Badge>
                <h2>
                  Good research makes
                  <br />
                  its reasoning visible.
                </h2>
                <p>
                  Credit Research Workbench connects financial evidence,
                  quantitative models, and documented conclusions in a single,
                  reproducible workflow.
                </p>
                <div>
                  <Link href="/credit" className="primary-button">
                    Explore Credit Lab <ArrowRight size={15} />
                  </Link>
                  <a
                    className="secondary-button"
                    href="https://github.com/AdityaKanthManne/KBRA_Research_Assistant"
                    target="_blank"
                    rel="noreferrer"
                  >
                    View repository <ArrowUpRight size={14} />
                  </a>
                </div>
              </section>
              <div className="pitch-grid">
                <section className="card">
                  <span className="eyebrow">THE RESEARCH PROBLEM</span>
                  <h2>Numbers need a chain of evidence.</h2>
                  <p className="prose">
                    A model output is useful only when a researcher can inspect
                    its inputs, reproduce its calculations, and understand where
                    it can fail. This project makes those questions part of the
                    interface.
                  </p>
                  <div className="pitch-questions">
                    {[
                      "Where did the data come from?",
                      "Which assumptions did we make?",
                      "How did the model perform?",
                      "What could make the result unreliable?",
                    ].map((t, i) => (
                      <div key={t}>
                        <span>0{i + 1}</span>
                        {t}
                      </div>
                    ))}
                  </div>
                </section>
                <section className="card">
                  <span className="eyebrow">COMPANY CONTEXT</span>
                  <h2>
                    <a
                      href="https://www.kbra.com/company/overview"
                      target="_blank"
                      rel="noreferrer"
                    >
                      KBRA <ArrowUpRight size={20} />
                    </a>
                  </h2>
                  <h3>KBRA Mission and Values</h3>
                  <p className="prose">
                    KBRA describes a mission centered on excellence and
                    integrity, with transparent credit assessments and tools
                    that help investors make informed decisions.
                  </p>
                  <a
                    className="text-link"
                    href="https://www.kbra.com/company/overview"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Official company overview <ExternalLink size={12} />
                  </a>
                  <h3>Research Design Vision</h3>
                  <p className="prose">
                    This independent research prototype explores how transparent
                    financial data, reproducible models, and clearly documented
                    assumptions can support rigorous credit analysis.
                  </p>
                  <p className="chart-note">
                    This is the project’s design vision. KBRA name used for
                    attributed context; no logo asset is redistributed.
                  </p>
                </section>
              </div>
              <section className="card">
                <SectionHead
                  eyebrow="VALUES IN PRACTICE"
                  title="From principle to implementation"
                />
                <div className="values-grid">
                  {[
                    [
                      "Integrity",
                      "Traceable sources, explicit synthetic labels, preserved inputs, and honest limitations.",
                    ],
                    [
                      "Innovation",
                      "Interactive forecasts, conditional simulations, calibration, and stress sensitivity.",
                    ],
                    [
                      "Collaboration",
                      "Shareable research notes, saved configurations, and readable methodology.",
                    ],
                  ].map(([a, b]) => (
                    <div key={a}>
                      <ShieldCheck size={22} />
                      <h3>{a}</h3>
                      <p>{b}</p>
                    </div>
                  ))}
                </div>
                <a
                  className="text-link"
                  href="https://www.kbra.com/company/corporate-social-responsibility"
                  target="_blank"
                  rel="noreferrer"
                >
                  KBRA’s published values <ExternalLink size={12} />
                </a>
              </section>
              <div className="pitch-grid">
                <section className="card">
                  <SectionHead
                    eyebrow="IMPLEMENTED CAPABILITIES"
                    title="A complete research loop"
                  />
                  <ul className="checklist">
                    {[
                      "Source inspection and point-in-time SEC fact filtering",
                      "Naive and ridge return forecasts with purged holdout",
                      "Seeded GBM simulation and percentile paths",
                      "Synthetic loan delinquency model with calibration",
                      "Separate default-loss assumptions and stress heatmap",
                      "Append-only runs, input snapshots, PDF / HTML exports",
                    ].map((t) => (
                      <li key={t}>
                        <Check size={16} />
                        {t}
                      </li>
                    ))}
                  </ul>
                  <Link
                    className="text-link"
                    href="/?demo=1"
                    onClick={() => setTour(true)}
                  >
                    Start the five-minute walkthrough <ArrowRight size={14} />
                  </Link>
                </section>
                <section className="card">
                  <SectionHead
                    eyebrow="AUTHOR & ROLE CONTEXT"
                    title="Aditya Kanth Manne"
                  />
                  <p className="prose">
                    Built as a portfolio demonstration for KBRA’s 2027 Summer
                    Intern – Quantitative Modeling role in New York. The project
                    emphasizes model development, validation, statistical
                    analysis, and critically reviewed AI-assisted engineering.
                  </p>
                  <a
                    className="text-link"
                    href="https://job-boards.greenhouse.io/krollbondratingagency/jobs/8974231002"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Original internship posting <ArrowUpRight size={14} />
                  </a>
                  <p className="chart-note">
                    Official references reviewed December 15, 2026. This
                    prototype does not implement KBRA’s proprietary methodology
                    or issue ratings.
                  </p>
                  <a
                    className="text-link"
                    href="https://www.kbra.com/understanding-ratings/rating-scales/long-term-credit-rating"
                    target="_blank"
                    rel="noreferrer"
                  >
                    KBRA rating scale context <ExternalLink size={12} />
                  </a>
                </section>
              </div>
              <Limitations
                items={[
                  "Demonstration observations are synthetic. No real-world predictive performance is established.",
                  "Single temporal holdout; stability, competing risks, stress calibration, and external validation remain future work.",
                  STATIC_DEMO
                    ? "GitHub Pages edition: public synthetic data and browser-local storage. Live API access remains in the local/server edition."
                    : "Local-first single-user application. Public deployment requires authentication, shared job limits, TLS, and operational controls.",
                  "Future releases: licensed loan ingestion, factor backtests, structured cash-flow waterfalls, and optional evidence-grounded AI commentary.",
                ]}
              />
            </>
          )}
          <footer>
            <span>
              Independent portfolio research prototype. Created by Aditya Kanth
              Manne.
            </span>
            <span>No affiliation with or endorsement by KBRA is implied.</span>
          </footer>
        </main>
      </div>
      {searchOpen && (
        <div className="overlay" onClick={() => setSearchOpen(false)}>
          <section
            className="search-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Company search"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="search-input">
              <Search size={20} />
              <input
                autoFocus
                value={query}
                placeholder={
                  mode === "demo"
                    ? "Search fictional companies…"
                    : "Search SEC issuers…"
                }
                onChange={(e) => setQuery(e.target.value)}
              />
              <button
                className="icon-button"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <div className="search-options">
              <span className="eyebrow">
                {mode === "demo"
                  ? "SYNTHETIC DEMONSTRATION COMPANIES"
                  : "LIVE SEC COMPANY DIRECTORY"}
              </span>
              {options.length ? (
                options.map((c) => (
                  <button
                    key={c.cik}
                    onClick={() => {
                      loadCompany(c.cik, mode, asOf, period);
                      setSearchOpen(false);
                      router.push(`/companies/${c.ticker}`);
                    }}
                  >
                    <span className="ticker-icon">{c.ticker.slice(0, 2)}</span>
                    <span>
                      <strong>{c.name}</strong>
                      <small>
                        {c.ticker} ·{" "}
                        {mode === "demo" ? "Fictional issuer" : `CIK ${c.cik}`}
                      </small>
                    </span>
                    <ArrowUpRight size={17} />
                  </button>
                ))
              ) : (
                <p className="muted">
                  No companies found.{" "}
                  {mode === "live"
                    ? "Confirm SEC_USER_AGENT is configured."
                    : "Try Northstar, Harbor, or Cedar."}
                </p>
              )}
            </div>
          </section>
        </div>
      )}
      {inspect && (
        <div className="overlay" onClick={() => setInspect(null)}>
          <section
            className="drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Source inspector"
            onClick={(e) => e.stopPropagation()}
          >
            <SectionHead
              eyebrow="SOURCE INSPECTOR"
              title={inspect.calculation?.name || human(inspect.metric)}
            >
              <button
                className="icon-button"
                aria-label="Close inspector"
                onClick={() => setInspect(null)}
              >
                <X size={19} />
              </button>
            </SectionHead>
            <div className="inspected-value">
              {inspect.calculation
                ? inspect.calculation.result === null
                  ? "Undefined"
                  : inspect.calculation.name.includes("margin") ||
                      inspect.calculation.name.includes("assets")
                    ? pct(inspect.calculation.result)
                    : `${inspect.calculation.result.toFixed(2)}×`
                : money(inspect.value)}
              <Badge
                tone={inspect.source === "synthetic-v1" ? "amber" : "green"}
              >
                {inspect.source}
              </Badge>
            </div>
            {inspect.calculation && (
              <div className="calculation-inputs">
                {[
                  inspect.calculation.numerator,
                  inspect.calculation.denominator,
                ].map((f, i) => (
                  <div className="inspector-row" key={f.metric}>
                    <span>
                      {i === 0 ? "Numerator" : "Denominator"} ·{" "}
                      {human(f.metric)}
                    </span>
                    <strong>{money(f.value)}</strong>
                    <small>
                      {f.concept} · period {f.end} · filed {f.filed}
                    </small>
                    {f.source_url && (
                      <a
                        className="text-link"
                        href={f.source_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Input filing <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
            {[
              [
                "Formula",
                inspect.calculation
                  ? `${human(inspect.calculation.numerator.metric)} / ${human(inspect.calculation.denominator.metric)}. Matching period ends and a positive denominator required.`
                  : "Reported financial fact.",
              ],
              [
                "Taxonomy / concept",
                `${inspect.taxonomy} / ${inspect.concept}`,
              ],
              [
                "Reporting period",
                `${inspect.start || "Instant"} → ${inspect.end}`,
              ],
              ["Available from filing date", inspect.filed],
              ["Form / accession", `${inspect.form} / ${inspect.accession}`],
              ["Unit", inspect.unit],
              ["Retrieved / generated at", inspect.retrieved_at],
            ].map(([a, b]) => (
              <div className="inspector-row" key={a}>
                <span>{a}</span>
                <strong>{b}</strong>
              </div>
            ))}
            {inspect.source_url ? (
              <a
                className="primary-button"
                href={inspect.source_url}
                target="_blank"
                rel="noreferrer"
              >
                Open SEC filing <ExternalLink size={15} />
              </a>
            ) : (
              <div className="notice">
                <Info size={16} />
                <p>
                  This fictional observation is generated by
                  data/demo/generate.py. It has no real filing or official
                  issuer source.
                </p>
              </div>
            )}
          </section>
        </div>
      )}
      {selectedRun && (
        <div className="overlay" onClick={() => setSelectedRun(null)}>
          <section
            className="run-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Saved research run"
            onClick={(e) => e.stopPropagation()}
          >
            <SectionHead
              eyebrow="IMMUTABLE RESEARCH RECORD"
              title={selectedRun.id}
            >
              <button
                className="icon-button"
                aria-label="Close run"
                onClick={() => setSelectedRun(null)}
              >
                <X size={19} />
              </button>
            </SectionHead>
            <div className="run-meta">
              <Badge>{human(selectedRun.model)}</Badge>
              <span>{dateText(selectedRun.created_at)}</span>
              <span>{selectedRun.duration_seconds}s</span>
            </div>
            <Result run={selectedRun} />
            <details>
              <summary>Reproducibility & configuration</summary>
              <pre>
                {JSON.stringify(
                  {
                    config: selectedRun.config,
                    snapshot_hash: selectedRun.snapshot_hash,
                    code_version: selectedRun.code_version,
                    source_hash: selectedRun.source_hash,
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
            <div className="result-actions">
              <button
                className="secondary-button"
                onClick={() => duplicate(selectedRun)}
              >
                Duplicate configuration
              </button>
              <a
                className="secondary-button"
                href={
                  STATIC_DEMO
                    ? "#download"
                    : `/api/runs/${selectedRun.id}/snapshot`
                }
                onClick={(event) =>
                  resourceClick(event, `/api/runs/${selectedRun.id}/snapshot`)
                }
                target="_blank"
                rel="noreferrer"
              >
                <Database size={14} />
                Input snapshot
              </a>
              <a
                className="secondary-button"
                href={STATIC_DEMO ? "#download" : `/api/runs/${selectedRun.id}`}
                onClick={(event) =>
                  resourceClick(event, `/api/runs/${selectedRun.id}`)
                }
                target="_blank"
                rel="noreferrer"
              >
                JSON
              </a>
              <button
                className="primary-button"
                disabled={busy}
                onClick={() => doReport(selectedRun)}
              >
                <FileText size={14} />
                Generate report
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
function Metrics({ run }: { run: Run }) {
  const isPercent = (k: string) =>
    /accuracy|probability|event_rate|precision|recall/.test(k);
  return (
    <div className="metric-grid">
      {Object.entries(run.metrics).map(([k, v]) => (
        <div key={k}>
          <span>{human(k)}</span>
          <strong>
            {isPercent(k)
              ? pct(v)
              : k.includes("usd") || k.startsWith("terminal_")
                ? money(v, 2)
                : Number.isInteger(v)
                  ? v.toLocaleString()
                  : v.toFixed(3)}
          </strong>
        </div>
      ))}
    </div>
  );
}
function Result({ run }: { run: Run }) {
  return (
    <>
      <section className="card result-card">
        <SectionHead eyebrow="CALCULATED RESULTS" title={human(run.model)}>
          <Badge tone="neutral">Synthetic / illustrative</Badge>
        </SectionHead>
        <Metrics run={run} />
        {run.forecast_price !== undefined && (
          <div className="forecast-value">
            <span>Implied point forecast</span>
            <strong>{money(run.forecast_price, 2)}</strong>
            <small>Target: {run.target}</small>
          </div>
        )}
        {run.evaluation && (
          <>
            <h3>Chronological holdout · USD</h3>
            <Chart
              data={run.evaluation}
              lines={["actual", "predicted", "baseline"]}
              kind="line"
            />
            <h3>Holdout residuals · USD</h3>
            <Chart
              data={run.evaluation}
              lines={["residual"]}
              kind="bar"
              height={180}
            />
          </>
        )}
        {run.bands && (
          <>
            <h3>Simulated price percentiles · USD</h3>
            <Chart
              data={run.bands}
              lines={["p05", "p25", "median", "p75", "p95"]}
              x="day"
              kind="line"
            />
            <p className="chart-note">
              Pointwise percentiles across seeded GBM paths; trading day on the
              horizontal axis.
            </p>
          </>
        )}
        {run.calibration && (
          <>
            <h3>Calibration · predicted vs observed</h3>
            <Chart
              data={run.calibration.map((c) => ({
                bucket: pct(c.predicted),
                predicted: c.predicted,
                observed: c.observed,
              }))}
              lines={["predicted", "observed"]}
              x="bucket"
              kind="bar"
              percent
            />
            <p className="chart-note">
              Equal-count probability bins. Bars compare mean predicted and
              observed event rates on holdout loans.
            </p>
          </>
        )}
        {run.cohorts && (
          <>
            <h3>Event rate by evaluation cohort</h3>
            <Chart
              data={run.cohorts}
              lines={["observed_event_rate"]}
              x="year"
              kind="bar"
              percent
              height={180}
            />
          </>
        )}
        {run.scenarios && (
          <Chart
            data={run.scenarios.map((s) => ({
              name: s.name,
              "expected loss": s.expected_loss || 0,
            }))}
            lines={["expected loss"]}
            x="name"
            kind="bar"
          />
        )}
        {run.training_period && (
          <div className="period-grid">
            <div>
              <span>Training baselines</span>
              <strong>{run.training_period.join(" → ")}</strong>
            </div>
            <div>
              <span>Holdout</span>
              <strong>{run.holdout_period?.join(" → ")}</strong>
            </div>
          </div>
        )}
        {run.coefficients && (
          <details>
            <summary>Model coefficients</summary>
            <p className="chart-note">
              Coefficients on standardized features; see methodology for units
              and target.
            </p>
            <pre>{JSON.stringify(run.coefficients, null, 2)}</pre>
          </details>
        )}
        {run.excluded && (
          <details>
            <summary>Excluded loan cohorts</summary>
            <pre>{JSON.stringify(run.excluded, null, 2)}</pre>
          </details>
        )}
        {run.leakage_checks && (
          <div className="safeguards">
            {run.leakage_checks.map((s) => (
              <span key={s}>
                <Check size={13} />
                {s}
              </span>
            ))}
          </div>
        )}
      </section>
      <Limitations items={run.limitations} />
    </>
  );
}
