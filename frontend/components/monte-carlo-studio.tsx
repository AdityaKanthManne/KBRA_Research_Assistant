"use client";
import { useEffect, useRef, useState } from "react";
import {
  Download,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  X,
} from "lucide-react";
import SimulationChart, { VIEWS, type View } from "./simulation-chart";
import {
  DEFAULT_SIMULATION,
  validateSimulation,
  pathDetails,
  countAbove,
  type SimulationConfig,
  type SimulationResult,
} from "@/lib/monte-carlo";
import { download } from "@/lib/research";

type Run = {
  id: string;
  time: string;
  config: SimulationConfig;
  median: number;
  p05: number;
  p95: number;
  mean: number;
};
const money = (n: number) =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
const percent = (n: number) => (100 * n).toFixed(1) + "%";
const speeds = [0.25, 0.5, 1, 2, 10];

function Parameter({
  label,
  value,
  min,
  max,
  step,
  change,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  change: (n: number) => void;
}) {
  return (
    <label className="studio-field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
      <input
        type="range"
        aria-label={label + " slider"}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </label>
  );
}
function dayProbability(r: SimulationResult, day: number, threshold: number) {
  const c = r.config;
  if (day === c.days)
    return {
      above: countAbove(r.terminal, threshold) / c.paths,
      below: (c.paths - countAbove(r.terminal, threshold, true)) / c.paths,
      touch: countAbove(r.peaks, threshold, true) / c.paths,
      loss: (c.paths - countAbove(r.terminal, c.initial * 0.8, true)) / c.paths,
      drawdown: countAbove(r.drawdowns, 0.3, true) / c.paths,
    };
  if (day === 0)
    return {
      above: Number(c.initial > threshold),
      below: Number(c.initial < threshold),
      touch: Number(c.initial >= threshold),
      loss: 0,
      drawdown: 0,
    };
  let above = 0,
    below = 0,
    touch = 0,
    loss = 0,
    drawdown = 0;
  for (let b = 0; b < r.bins; b++) {
    const price =
      c.initial *
      Math.exp(r.logMin + ((r.logMax - r.logMin) * (b + 0.5)) / r.bins);
    const n = r.density[day * r.bins + b],
      p = r.peakDensity[day * r.bins + b];
    if (price > threshold) above += n;
    if (price < threshold) below += n;
    if (price >= threshold) touch += p;
    if (price < c.initial * 0.8) loss += n;
  }
  if (threshold <= c.initial) touch = c.paths;
  for (let b = 15; b < 50; b++) drawdown += r.drawdownDensity[day * 50 + b];
  return {
    above: above / c.paths,
    below: below / c.paths,
    touch: touch / c.paths,
    loss: loss / c.paths,
    drawdown: drawdown / c.paths,
  };
}
export default function MonteCarloStudio({
  loadedPrice,
  symbol,
  addNote,
  onRun,
}: {
  loadedPrice?: number;
  symbol: string;
  addNote: (title: string, body: string) => void;
  onRun?: (action: string) => void;
}) {
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_SIMULATION);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false),
    [stage, setStage] = useState("Ready"),
    [progress, setProgress] = useState(0);
  const [totalPaths, setTotalPaths] = useState(config.paths);
  const [elapsed, setElapsed] = useState(0),
    [error, setError] = useState("");
  const [day, setDay] = useState(0),
    [playing, setPlaying] = useState(false),
    [speed, setSpeed] = useState(1);
  const [view, setView] = useState<View>("fan"),
    [threshold, setThreshold] = useState(120);
  const [selected, setSelected] = useState(1),
    [compare, setCompare] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false),
    [mode, setMode] = useState<"beginner" | "analyst" | "researcher">(
      "analyst",
    );
  const [runs, setRuns] = useState<Run[]>([]),
    [loaded, setLoaded] = useState(false);
  const [runA, setRunA] = useState(""),
    [runB, setRunB] = useState("");
  const studio = useRef<HTMLElement>(null),
    worker = useRef<Worker | null>(null);
  const dayRef = useRef(0),
    chartHost = useRef<HTMLDivElement>(null);
  const setPosition = (d: number) => {
    dayRef.current = d;
    setDay(Math.round(d));
  };
  useEffect(() => {
    try {
      const saved = JSON.parse(
        localStorage.getItem("mc-studio-runs-v1") || "[]",
      );
      if (Array.isArray(saved)) setRuns(saved.slice(0, 30));
    } catch {}
    setLoaded(true);
    return () => worker.current?.terminate();
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem("mc-studio-runs-v1", JSON.stringify(runs));
      } catch {}
  }, [runs, loaded]);
  useEffect(() => {
    if (!playing || !result) return;
    let frame = 0,
      last = performance.now(),
      lastPaint = last;
    const tick = (now: number) => {
      const delta = now - last;
      last = now;
      dayRef.current += ((delta * result.config.days) / 10000) * speed;
      if (dayRef.current >= result.config.days) {
        dayRef.current = result.config.days;
        setDay(result.config.days);
        setPlaying(false);
        return;
      }
      if (now - lastPaint >= 40) {
        setDay(Math.floor(dayRef.current));
        lastPaint = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, result, speed]);
  const update = <K extends keyof SimulationConfig>(
    key: K,
    value: SimulationConfig[K],
  ) => setConfig((c) => ({ ...c, [key]: value }));
  const cancel = () => {
    worker.current?.terminate();
    worker.current = null;
    setRunning(false);
    setStage("Cancelled");
    setPlaying(false);
  };
  const run = (settings = config) => {
    setError("");
    setPlaying(false);
    try {
      validateSimulation(settings);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    worker.current?.terminate();
    setResult(null);
    setRunning(true);
    setProgress(0);
    setTotalPaths(settings.paths);
    setElapsed(0);
    setStage("Validating parameters");
    setPosition(0);
    setSelected(1);
    setCompare(null);
    const w = new Worker(
      new URL("../lib/monte-carlo-worker.ts", import.meta.url),
    );
    worker.current = w;
    w.onmessage = (event: MessageEvent) => {
      const m = event.data;
      if (m.type === "stage") setStage(m.name);
      if (m.type === "progress") {
        setProgress(m.completed);
        setElapsed(m.elapsedMs);
      }
      if (m.type === "error") {
        setError(m.error);
        setRunning(false);
        setStage("Failed");
        w.terminate();
        worker.current = null;
      }
      if (m.type === "complete") {
        const r = m.result as SimulationResult;
        onRun?.(
          "Monte Carlo · " +
            r.config.paths.toLocaleString() +
            " paths · seed " +
            r.config.seed,
        );
        setResult(r);
        setRunning(false);
        setProgress(r.config.paths);
        setElapsed(r.elapsedMs);
        setStage("Calculation complete");
        setThreshold(r.config.initial * 1.2);
        setPosition(0);
        setPlaying(true);
        const id = crypto.randomUUID();
        setRuns((old) =>
          [
            {
              id,
              time: new Date().toISOString(),
              config: r.config,
              median: r.median,
              p05: r.p05,
              p95: r.p95,
              mean: r.mean,
            },
            ...old,
          ].slice(0, 30),
        );
        setRunA(id);
        w.terminate();
        worker.current = null;
      }
    };
    w.onerror = () => {
      setError("Simulation worker could not complete.");
      setRunning(false);
      setStage("Failed");
      w.terminate();
      worker.current = null;
    };
    w.postMessage({ config: settings });
  };
  const seek = (d: number) => {
    setPlaying(false);
    setPosition(d);
  };
  const play = () => {
    if (!result) return;
    if (dayRef.current >= result.config.days) setPosition(0);
    setPlaying((v) => !v);
  };
  const full = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (studio.current?.requestFullscreen)
        await studio.current.requestFullscreen();
      else setError("Full-screen mode is unavailable in this browser.");
    } catch {
      setError("Full-screen mode is unavailable in this browser.");
    }
  };
  const probs = result ? dayProbability(result, day, threshold) : null;
  const selectedPath = result
    ? pathDetails(result, selected, day, threshold)
    : null;
  const otherPath =
    result && compare ? pathDetails(result, compare, day, threshold) : null;
  const exportPath = () => {
    if (!result || !selectedPath) return;
    const c = result.config,
      offset = (selected - 1) * (c.days + 1);
    const rows = ["day,price,normal_shock"];
    for (let d = 0; d <= c.days; d++)
      rows.push(
        [
          d,
          result.paths[offset + d],
          d ? result.shocks[(selected - 1) * c.days + d - 1] : "",
        ].join(","),
      );
    download("gbm-path-" + selected + ".csv", rows.join("\n"), "text/csv");
  };
  const exportConfig = (c: SimulationConfig) =>
    download(
      "gbm-configuration.json",
      JSON.stringify(c, null, 2),
      "application/json",
    );
  const exportChart = () => {
    const canvas = chartHost.current?.querySelector("canvas");
    canvas?.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = "gbm-" + view + ".png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "image/png");
  };
  const maxShown = result
    ? Math.min(result.config.paths, result.config.displayed)
    : 1;
  const stale =
    result && JSON.stringify(config) !== JSON.stringify(result.config);
  const compareRuns = [
    runs.find((r) => r.id === runA),
    runs.find((r) => r.id === runB),
  ];
  return (
    <section
      className="research-card mc-studio"
      ref={studio}
      aria-label="Monte Carlo Simulation Studio"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">INTERACTIVE MODEL</div>
          <h2>Monte Carlo Simulation Studio</h2>
          <p>Geometric Brownian motion · Seeded, browser-based computation</p>
        </div>
        <div className="studio-actions">
          <label>
            Detail level{" "}
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as typeof mode)}
            >
              <option value="beginner">Beginner</option>
              <option value="analyst">Analyst</option>
              <option value="researcher">Researcher</option>
            </select>
          </label>
          <button onClick={() => void full()}>
            <Maximize2 size={16} /> Full screen
          </button>
        </div>
      </div>
      <div className="studio-layout">
        <aside className="studio-controls">
          <button
            className="studio-collapse"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
          >
            {collapsed ? "Show assumptions" : "Hide assumptions"}
          </button>
          {!collapsed && (
            <>
              <Parameter
                label="Initial price (USD)"
                value={config.initial}
                min={1}
                max={1000}
                step={1}
                change={(v) => update("initial", v)}
              />
              {loadedPrice && (
                <button onClick={() => update("initial", loadedPrice)}>
                  Use {symbol} price
                </button>
              )}
              <Parameter
                label="Annual expected return (%)"
                value={Number((config.drift * 100).toFixed(2))}
                min={-50}
                max={100}
                step={0.5}
                change={(v) => update("drift", v / 100)}
              />
              <Parameter
                label="Annual volatility (%)"
                value={Number((config.volatility * 100).toFixed(2))}
                min={0}
                max={200}
                step={0.5}
                change={(v) => update("volatility", v / 100)}
              />
              <label className="studio-field">
                Forecast horizon
                <select
                  value={config.days}
                  onChange={(e) => update("days", +e.target.value)}
                >
                  {[21, 63, 126, 252, 504].map((n) => (
                    <option key={n} value={n}>
                      {n} trading days
                    </option>
                  ))}
                </select>
              </label>
              <label className="studio-field">
                Simulation paths
                <select
                  value={config.paths}
                  onChange={(e) => update("paths", +e.target.value)}
                >
                  {[100, 1000, 5000, 10000, 50000, 100000].map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
              <label className="studio-field">
                Random seed
                <input
                  type="number"
                  min={0}
                  max={4294967295}
                  step={1}
                  value={config.seed}
                  onChange={(e) => update("seed", +e.target.value)}
                />
              </label>
              <label className="studio-field">
                Simulation model
                <select value={config.model} onChange={() => {}}>
                  <option value="GBM">Geometric Brownian motion</option>
                </select>
              </label>
              <label className="studio-field">
                Displayed paths
                <select
                  value={config.displayed}
                  onChange={(e) => update("displayed", +e.target.value)}
                >
                  {[25, 100, 500, 1000, 2000].map((n) => (
                    <option key={n} value={n}>
                      {n.toLocaleString()}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <div className="studio-actions">
            <button
              className="studio-primary"
              onClick={() => run()}
              disabled={running}
            >
              <Play size={16} /> Run simulation
            </button>
            {running && (
              <button onClick={cancel}>
                <X size={16} /> Cancel
              </button>
            )}
            <button
              onClick={() =>
                update("seed", crypto.getRandomValues(new Uint32Array(1))[0])
              }
            >
              New seed
            </button>
            <button onClick={() => setConfig(DEFAULT_SIMULATION)}>
              <RotateCcw size={15} /> Reset
            </button>
          </div>
          <label className="studio-field">
            Playback speed · {speed}×
            <input
              type="range"
              min={0}
              max={4}
              step={1}
              value={speeds.indexOf(speed)}
              onChange={(e) => setSpeed(speeds[+e.target.value])}
            />
          </label>
        </aside>
        <div className="studio-main">
          <div className="studio-monitor" role="status" aria-live="polite">
            <strong>
              {result
                ? `Calculation complete — ${playing ? "animated replay playing" : day === result.config.days ? "replay finished" : "replay paused"}`
                : stage}
            </strong>
            {running && <progress max={totalPaths} value={progress} />}
            <small>
              {running
                ? `${progress.toLocaleString()} / ${totalPaths.toLocaleString()} paths · ${((progress / totalPaths) * 100).toFixed(1)}% · ${(elapsed / 1000).toFixed(2)}s · ${elapsed ? Math.round((progress / elapsed) * 1000).toLocaleString() : "—"} paths/s`
                : result
                  ? `${result.config.paths.toLocaleString()} paths computed in ${(elapsed / 1000).toFixed(2)}s`
                  : "Run a simulation to begin."}
            </small>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {stale && (
            <p className="studio-warning">
              Assumptions changed. Run again to update the results.
            </p>
          )}
          {result ? (
            <>
              <div
                className="studio-tabs"
                aria-label="Simulation visualization"
              >
                {VIEWS.map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={view === id}
                    className={view === id ? "selected" : ""}
                    onClick={() => setView(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div ref={chartHost}>
                <SimulationChart
                  result={result}
                  day={day}
                  view={view}
                  threshold={threshold}
                  setThreshold={setThreshold}
                  selected={selected}
                  compare={compare}
                  onSelect={setSelected}
                />
                {view === "convergence" && (
                  <details className="studio-explanation" open>
                    <summary>Convergence estimates</summary>
                    <p>
                      Gray reference · analytical GBM mean{" "}
                      {money(result.expectedMean)}. Shading · approximate 95%
                      sampling interval.
                    </p>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Paths</th>
                            <th>Mean</th>
                            <th>Standard error</th>
                            <th>95% interval</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.convergence.map((p) => (
                            <tr key={p.paths}>
                              <td>{p.paths.toLocaleString()}</td>
                              <td>{money(p.mean)}</td>
                              <td>{money(p.standardError)}</td>
                              <td>
                                {money(p.mean - 1.96 * p.standardError)} –{" "}
                                {money(p.mean + 1.96 * p.standardError)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </div>
              <div className="studio-actions">
                <button onClick={play}>
                  {playing ? <Pause size={16} /> : <Play size={16} />}{" "}
                  {playing ? "Pause" : "Play"}
                </button>
                <button onClick={() => seek(0)}>
                  <RotateCcw size={16} /> Restart playback
                </button>
                <button
                  onClick={() => seek(Math.min(result.config.days, day + 1))}
                >
                  <SkipForward size={16} /> Next day
                </button>
                <button onClick={exportChart}>
                  <Download size={16} /> Chart PNG
                </button>
              </div>
              <label className="studio-field">
                Timeline · Day {day} / {result.config.days}
                <input
                  type="range"
                  min={0}
                  max={result.config.days}
                  value={day}
                  onChange={(e) => seek(+e.target.value)}
                />
              </label>
              <small>
                {result.config.paths.toLocaleString()} simulated ·{" "}
                {maxShown.toLocaleString()} stored for inspection · All paths
                contribute to statistics.
              </small>
              <div className="studio-detail-grid">
                <section className="studio-panel">
                  <h3>Probability calculator</h3>
                  <label className="studio-field">
                    Price threshold (USD)
                    <input
                      type="number"
                      min=".01"
                      step=".01"
                      value={threshold}
                      onChange={(e) =>
                        setThreshold(Math.max(0.01, +e.target.value))
                      }
                    />
                  </label>
                  <dl className="studio-metrics">
                    {(
                      [
                        ["Finish above", probs!.above],
                        ["Finish below", probs!.below],
                        ["Reach or exceed", probs!.touch],
                        ["Lose over 20%", probs!.loss],
                        ["Drawdown ≥ 30%", probs!.drawdown],
                      ] as [string, number][]
                    ).map(([label, v]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{percent(v)}</dd>
                      </div>
                    ))}
                  </dl>
                  <small>
                    {day === result.config.days
                      ? "Exact sample counts at the horizon."
                      : "Intermediate-day probabilities use binned prices."}{" "}
                    Touch includes day 0 and uses daily observations.
                  </small>
                </section>
                <section className="studio-panel">
                  <h3>Investigate paths</h3>
                  <div className="studio-actions">
                    <label>
                      Path #{" "}
                      <input
                        type="number"
                        min={1}
                        max={maxShown}
                        value={selected}
                        onChange={(e) =>
                          setSelected(
                            Math.max(
                              1,
                              Math.min(
                                maxShown,
                                Math.floor(+e.target.value) || 1,
                              ),
                            ),
                          )
                        }
                      />
                    </label>
                    <label>
                      Compare #{" "}
                      <input
                        type="number"
                        min={0}
                        max={maxShown}
                        value={compare || 0}
                        onChange={(e) =>
                          setCompare(
                            Math.max(
                              0,
                              Math.min(
                                maxShown,
                                Math.floor(+e.target.value) || 0,
                              ),
                            ) || null,
                          )
                        }
                      />
                    </label>
                  </div>
                  {[
                    ["Selected", selected, selectedPath],
                    ["Comparison", compare, otherPath],
                  ].map(([label, id, detail]) => {
                    const p = detail as ReturnType<typeof pathDetails>;
                    return (
                      p && (
                        <div key={String(label)}>
                          <strong>
                            {String(label)} path #{String(id)}
                          </strong>
                          <dl className="studio-metrics">
                            {[
                              ["Price at day", money(p.last)],
                              ["Highest", money(p.high)],
                              ["Lowest", money(p.low)],
                              ["Max drawdown", percent(p.drawdown)],
                              ["Return", percent(p.totalReturn)],
                              [
                                "First threshold reach",
                                p.crossing === null ? "—" : "Day " + p.crossing,
                              ],
                            ].map(([k, v]) => (
                              <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      )
                    );
                  })}
                  <div className="studio-actions">
                    <button onClick={() => setView("paths")}>
                      Show selected paths
                    </button>
                    <button onClick={exportPath}>
                      <Download size={16} /> Path CSV + shocks
                    </button>
                  </div>
                </section>
              </div>
              <section className="studio-panel">
                <h3>Terminal outcomes</h3>
                <dl className="studio-metrics">
                  {[
                    ["5th percentile", money(result.p05)],
                    ["Median", money(result.median)],
                    ["Mean", money(result.mean)],
                    ["95th percentile", money(result.p95)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <h3>Simulation validation</h3>
                <dl className="studio-metrics">
                  {[
                    ["Analytical GBM mean", money(result.expectedMean)],
                    ["Monte Carlo mean", money(result.mean)],
                    [
                      "Monte Carlo standard error",
                      money(result.meanStandardError),
                    ],
                    [
                      "Mean difference",
                      money(result.mean - result.expectedMean),
                    ],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
                <small>
                  The analytical mean is S₀ exp(μT). Sampling error decreases
                  with more independent paths.
                </small>
                <div className="studio-actions">
                  <button onClick={() => run(result.config)}>
                    Replay same seed
                  </button>
                  <button onClick={() => exportConfig(result.config)}>
                    <Download size={16} /> Export configuration
                  </button>
                  <button
                    onClick={() =>
                      addNote(
                        "Monte Carlo simulation",
                        `${result.config.paths.toLocaleString()} GBM paths, seed ${result.config.seed}, ${result.config.days} days. Initial ${money(result.config.initial)}, drift ${percent(result.config.drift)}, volatility ${percent(result.config.volatility)}. Median ${money(result.median)}, 5–95% range ${money(result.p05)}–${money(result.p95)}. Constant parameters, daily steps.`,
                      )
                    }
                  >
                    Add findings to notes
                  </button>
                </div>
              </section>
            </>
          ) : (
            <div className="studio-placeholder">
              Choose assumptions and run the simulation to view paths and
              distributions.
            </div>
          )}
        </div>
      </div>
      <details
        className="studio-explanation"
        open={mode === "beginner" || mode === "researcher"}
      >
        <summary>
          {mode === "beginner"
            ? "How the model works"
            : "Equation and assumptions"}
        </summary>
        <p>
          Each daily price multiplies the previous price by a random lognormal
          return.
        </p>
        <code>
          S(t+Δt) = S(t) exp[(μ − σ²/2)Δt + σ√Δt Z], Z ~ N(0,1), Δt = 1/252
        </code>
        <p>
          Drift and volatility remain constant. The model excludes jumps, costs
          and changing market regimes. Binned fan and density views approximate
          all simulated paths.
        </p>
        {mode === "researcher" && (
          <p>
            Generator: Mulberry32 with Box–Muller normals. The seed and
            parameters reproduce the same path stream. Terminal statistics use
            all paths.
          </p>
        )}
        {mode === "beginner" && result && day > 0 && (
          <div className="studio-panel">
            <h3>
              Day {day} · Path #{selected}
            </h3>
            <p>
              Previous price{" "}
              {money(
                result.paths[
                  (selected - 1) * (result.config.days + 1) + day - 1
                ],
              )}
            </p>
            <p>
              Random shock Z ={" "}
              {result.shocks[
                (selected - 1) * result.config.days + day - 1
              ].toFixed(4)}
            </p>
            <p>
              Daily log return ={" "}
              {(
                (result.config.drift - result.config.volatility ** 2 / 2) /
                252
              ).toFixed(6)}
              {" + "}
              {(result.config.volatility / Math.sqrt(252)).toFixed(6)}
              {" × "}
              {result.shocks[
                (selected - 1) * result.config.days + day - 1
              ].toFixed(4)}
            </p>
            <p>
              New price{" "}
              {money(
                result.paths[(selected - 1) * (result.config.days + 1) + day],
              )}
            </p>
          </div>
        )}
      </details>
      <details className="studio-explanation">
        <summary>Experiment history · {runs.length} runs</summary>
        {runs.length ? (
          <>
            <div className="studio-actions">
              <label>
                Run A{" "}
                <select value={runA} onChange={(e) => setRunA(e.target.value)}>
                  <option value="">Select</option>
                  {runs.map((r, i) => (
                    <option key={r.id} value={r.id}>
                      Run {runs.length - i} · {r.time.slice(0, 16)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Run B{" "}
                <select value={runB} onChange={(e) => setRunB(e.target.value)}>
                  <option value="">Select</option>
                  {runs.map((r, i) => (
                    <option key={r.id} value={r.id}>
                      Run {runs.length - i} · {r.time.slice(0, 16)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="studio-run-grid">
              {compareRuns.map(
                (r, i) =>
                  r && (
                    <div className="studio-panel" key={i}>
                      <strong>Run {i ? "B" : "A"}</strong>
                      <p>
                        {r.config.paths.toLocaleString()} paths · Seed{" "}
                        {r.config.seed}
                      </p>
                      <p>
                        Drift {percent(r.config.drift)} · Volatility{" "}
                        {percent(r.config.volatility)}
                      </p>
                      <p>
                        Median {money(r.median)} · 5–95% {money(r.p05)}–
                        {money(r.p95)}
                      </p>
                      <button
                        onClick={() => {
                          setConfig(r.config);
                          run(r.config);
                        }}
                      >
                        Restore and replay
                      </button>
                      <button onClick={() => exportConfig(r.config)}>
                        Export configuration
                      </button>
                    </div>
                  ),
              )}
            </div>
          </>
        ) : (
          <p>Completed simulations are saved in this browser.</p>
        )}
      </details>
    </section>
  );
}
