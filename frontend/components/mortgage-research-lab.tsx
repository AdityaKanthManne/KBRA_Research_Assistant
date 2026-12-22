"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Chart from "./chart";
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Database,
  Layers3,
  Waves,
  ShieldCheck,
  FileText,
} from "lucide-react";
import {
  DataExplorer,
  DealExplorer,
  Metric,
  ModelExplorer,
  pct,
  usd,
} from "./mortgage-lab-views";
import {
  DEFAULT_MORTGAGE,
  FEATURES,
  DATA_VERSION,
  MODEL_VERSION,
  type MortgageConfig,
  type MortgageLoan,
} from "@/lib/mortgage-data";
import {
  DEFAULT_MODEL,
  modelDiagnostics,
  type ModelName,
  type ModelOptions,
} from "@/lib/mortgage-models";
import {
  SCENARIOS,
  calibrateMean,
  macroShift,
  stressProbabilities,
  allocateLoss,
  reviewSimulation,
  type MacroScenario,
} from "@/lib/credit-transmission";
import { DEFAULT_DEAL } from "@/lib/structured-deal";
import { seniorAttachment } from "@/lib/credit-transmission";
import { hypotheses, reviewResearch } from "@/lib/credit-review";
import {
  EXPERIMENTS,
  readExperiment,
  serializeRun,
  type ExperimentRecord,
  type RunResult,
  type TrainedSession,
} from "@/lib/research-session";
import { parseMortgageCsv } from "@/lib/mortgage-import";
import { download } from "@/lib/research";
import {
  downloadMortgageReport,
  exportDealCsv,
  exportLossCsv,
  REPORT_TITLE,
} from "@/lib/mortgage-report";
import {
  validateDeal,
  type DealConfig,
  type DealMonth,
} from "@/lib/structured-deal";
import type {
  ReverseTarget,
  ReverseVariable,
} from "@/lib/reverse-stress-worker";
import type { ValidationResult } from "@/lib/validation-worker";
import publicMacro from "@/lib/public-macro-snapshot.json";
import { thresholdMetrics, type CreditFit } from "@/lib/credit-studio";

export type LabTab =
  | "Overview"
  | "Research"
  | "Data"
  | "Modeling"
  | "Simulation"
  | "Structured finance"
  | "Validation"
  | "Experiments"
  | "Reports"
  | "Reviewer";
export const LAB_TABS: LabTab[] = [
  "Overview",
  "Research",
  "Data",
  "Modeling",
  "Simulation",
  "Structured finance",
  "Validation",
  "Experiments",
  "Reports",
  "Reviewer",
];
type ReverseResult = {
  variable: ReverseVariable;
  target: ReverseTarget;
  starting: number | null;
  distance: number | null;
  value: number | null;
  outcome: number | null;
  method: string;
  monotonic: boolean;
  points: { x: number; y: number }[];
  basis: string;
};
const defaultScenario = () => ({ ...SCENARIOS.Severe });
const metrics = (m: ReturnType<typeof modelDiagnostics>) =>
  `${pct(m.accuracy)} accuracy · ${pct(m.recall)} recall`;
function TransmissionGraphic() {
  return (
    <div className="transmission-graphic" aria-hidden="true">
      <div className="graphic-caption">
        <span className="graphic-dot" /> Transmission framework
      </div>
      <svg viewBox="0 0 440 215" preserveAspectRatio="xMidYMid meet">
        <defs>
          <linearGradient id="transmission-area" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#75b9ff" stopOpacity=".35" />
            <stop offset="1" stopColor="#75b9ff" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="transmission-line">
            <stop stopColor="#75b9ff" />
            <stop offset="1" stopColor="#b9f1f4" />
          </linearGradient>
        </defs>
        {[25, 65, 105, 145, 185].map((y) => (
          <path key={y} d={`M10 ${y} H430`} stroke="#b8d7ff" opacity=".12" />
        ))}
        {[25, 85, 145, 205, 265, 325, 385].map((x) => (
          <path key={x} d={`M${x} 12 V196`} stroke="#b8d7ff" opacity=".09" />
        ))}
        <path
          d="M10 180 C65 180 71 160 104 132 S153 45 196 50 S250 129 286 151 S371 177 430 180 V196 H10Z"
          fill="url(#transmission-area)"
        />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M10 180 C${65 + i * 2} 180 ${71 + i * 4} ${160 + i * 2} ${104 + i * 7} ${132 - i * 5} S${153 + i * 7} ${45 + i * 3} ${196 + i * 7} ${50 + i * 4} S${250 + i * 7} ${129 + i * 2} ${286 + i * 5} 151 S371 177 430 180`}
            stroke="url(#transmission-line)"
            strokeWidth={i === 0 ? 2.5 : 1.1}
            opacity={i === 0 ? 1 : 0.38}
            fill="none"
          />
        ))}
        <path
          d="M316 16 V196"
          stroke="#a3ddff"
          strokeDasharray="4 5"
          opacity=".7"
        />
        <circle cx="316" cy="165" r="4" fill="#b9f1f4" />
      </svg>
      <div className="graphic-foot">
        <span>Portfolio loss distribution</span>
        <span>Illustrative</span>
      </div>
    </div>
  );
}
export default function MortgageResearchLab({
  tab,
  setTab,
  presentation,
  onExitPresentation,
  onRun,
}: {
  tab: LabTab;
  setTab: (t: LabTab) => void;
  presentation: boolean;
  onExitPresentation: () => void;
  onRun: (s: string) => void;
}) {
  const [config, setConfig] = useState<MortgageConfig>(DEFAULT_MORTGAGE);
  const [options, setOptions] = useState<ModelOptions>(DEFAULT_MODEL);
  const [scenario, setScenario] = useState<MacroScenario>(defaultScenario);
  const [selected, setSelected] = useState<ModelName>("Logistic");
  const [paths, setPaths] = useState(10000),
    [seed, setSeed] = useState(42);
  const [mode, setMode] = useState<"stress" | "correlation">("stress");
  const [simulationView, setSimulationView] = useState("Quantiles");
  const [trained, setTrained] = useState<TrainedSession | null>(null),
    [run, setRun] = useState<RunResult | null>(null);
  const [stage, setStage] = useState(""),
    [error, setError] = useState(""),
    [progress, setProgress] = useState(0),
    [elapsed, setElapsed] = useState(0);
  const [training, setTraining] = useState(false),
    [simulating, setSimulating] = useState(false),
    [simulationPaused, setSimulationPaused] = useState(false),
    [simulationEnabled, setSimulationEnabled] = useState(true),
    [simulationRevision, setSimulationRevision] = useState(0);
  const [imported, setImported] = useState<MortgageLoan[] | null>(null);
  const [source, setSource] = useState<TrainedSession["source"]>();
  const [threshold, setThreshold] = useState(0.5),
    [fnCost, setFnCost] = useState(5),
    [fpCost, setFpCost] = useState(1),
    [capacity, setCapacity] = useState(500);
  const [deal, setDeal] = useState<DealConfig>(DEFAULT_DEAL),
    [rows, setRows] = useState<DealMonth[] | null>(null),
    [projecting, setProjecting] = useState(false);
  const [reverseVar, setReverseVar] = useState<ReverseVariable>("Default odds"),
    [reverseTarget, setReverseTarget] =
      useState<ReverseTarget>("Senior first loss");
  const [reverse, setReverse] = useState<ReverseResult | null>(null),
    [searching, setSearching] = useState(false);
  const [checks, setChecks] = useState<ValidationResult[] | null>(null),
    [validating, setValidating] = useState(false),
    [lossThreshold, setLossThreshold] = useState(50000000);
  const validationWorker = useRef<Worker | null>(null);
  const projectionWorker = useRef<Worker | null>(null);
  const reverseWorker = useRef<Worker | null>(null);
  const [records, setRecords] = useState<ExperimentRecord[]>([]),
    [recordReady, setRecordReady] = useState(false);
  const [compareIds, setCompareIds] = useState<[string, string]>(["", ""]);
  const [experimentName, setExperimentName] = useState(EXPERIMENTS[4][1]),
    [notes, setNotes] = useState(""),
    [conclusion, setConclusion] = useState("");
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [presentStep, setPresentStep] = useState(0),
    [trace, setTrace] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<{
    accuracy: number;
    recall: number;
    precision: number;
    f1: number;
    cost: number;
    tp: number;
    tn: number;
    fp: number;
    fn: number;
  } | null>(null);
  const workers = useRef<Worker[]>([]);
  const addWorker = (w: Worker) => {
    workers.current.push(w);
    return w;
  };
  const stop = (w: Worker | null) => {
    if (w) {
      w.terminate();
      workers.current = workers.current.filter((x) => x !== w);
    }
  };
  useEffect(() => {
    if (validationWorker.current) {
      stop(validationWorker.current);
      validationWorker.current = null;
    }
    setChecks(null);
    setValidating(false);
  }, [trained, run, rows, imported]);
  useEffect(() => {
    if (projectionWorker.current) stop(projectionWorker.current);
    if (reverseWorker.current) stop(reverseWorker.current);
    projectionWorker.current = null;
    reverseWorker.current = null;
    setProjecting(false);
    setSearching(false);
    setReverse(null);
  }, [run, deal, reverseVar, reverseTarget]);
  const validate = () => {
    if (!trained || !run) return;
    if (validationWorker.current) stop(validationWorker.current);
    setValidating(true);
    setChecks(null);
    const w = addWorker(
      new Worker(new URL("../lib/validation-worker.ts", import.meta.url)),
    );
    validationWorker.current = w;
    w.onmessage = (e: MessageEvent) => {
      if (e.data.type === "complete") setChecks(e.data.checks);
      setValidating(false);
      validationWorker.current = null;
      stop(w);
    };
    w.onerror = () => {
      setError("Validation execution failed.");
      setValidating(false);
      validationWorker.current = null;
      stop(w);
    };
    w.postMessage({ session: trained, run, rows, imported });
  };
  const trainingWorker = useRef<Worker | null>(null);
  const simulationWorker = useRef<Worker | null>(null);
  useEffect(() => () => workers.current.forEach((w) => w.terminate()), []);
  useEffect(() => {
    try {
      const a = JSON.parse(
        localStorage.getItem("mortgage-research-experiments-v1") || "[]",
      );
      if (Array.isArray(a)) setRecords(a.slice(0, 30).map(readExperiment));
    } catch {}
    setRecordReady(true);
  }, []);
  useEffect(() => {
    if (recordReady)
      try {
        localStorage.setItem(
          "mortgage-research-experiments-v1",
          JSON.stringify(records),
        );
      } catch {
        setError("Experiment storage is full. Export a JSON copy.");
      }
  }, [records, recordReady]);
  useEffect(() => {
    if (presentation) {
      setPresentStep(0);
      setTab("Overview");
    }
  }, [presentation, setTab]);
  const model = trained?.models.find((m) => m.name === selected) || null;
  const activeConfig = useMemo(
    () => JSON.stringify({ config, options, source }),
    [config, options, source],
  );
  const staleTraining =
    !!trained &&
    activeConfig !==
      JSON.stringify({
        config: trained.config,
        options: trained.options,
        source: trained.source,
      });
  const startTraining = (
    c = config,
    o = options,
    history = imported,
    origin = source,
    restoredDeal?: DealConfig,
  ) => {
    if (trainingWorker.current) stop(trainingWorker.current);
    setTraining(true);
    setError("");
    setStage("Starting research worker");
    setRun(null);
    setRows(null);
    setReverse(null);
    const start = performance.now();
    const w = addWorker(
      new Worker(
        new URL("../lib/mortgage-research-worker.ts", import.meta.url),
      ),
    );
    trainingWorker.current = w;
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "stage") setStage(m.name);
      if (m.type === "complete") {
        setTrained({
          config: { ...c },
          options: { ...o },
          portfolio: m.portfolio,
          models: m.models,
          quality: m.quality,
          cohortQuality: m.cohortQuality,
          split: m.split,
          excluded: m.excluded,
          source: origin,
          trainedAt: new Date().toISOString(),
          runtimeMs: performance.now() - start,
        });
        setTraining(false);
        setStage("Model fitting complete");
        stop(w);
        trainingWorker.current = null;
        setDeal(
          restoredDeal || {
            ...DEFAULT_DEAL,
            tranches: DEFAULT_DEAL.tranches.map((t) => ({
              ...t,
              principal: (t.principal / 500000000) * c.balance,
            })),
            reserve: c.balance * 0.02,
          },
        );
        onRun("Mortgage models fitted");
      }
      if (m.type === "error") {
        setError(m.error);
        setTraining(false);
        stop(w);
        trainingWorker.current = null;
      }
    };
    w.onerror = () => {
      setError("Mortgage model worker failed.");
      setTraining(false);
      stop(w);
      trainingWorker.current = null;
    };
    w.postMessage({ config: c, model: o, historical: history || undefined });
  };
  useEffect(() => {
    if (!trained || !model || training) return;
    if (!simulationEnabled) {
      setSimulating(false);
      return;
    }
    let w: Worker | null = null,
      active = true;
    setRun(null);
    setRows(null);
    setReverse(null);
    setSimulating(true);
    setSimulationPaused(false);
    setProgress(0);
    setElapsed(0);
    const timer = setTimeout(() => {
      try {
        if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295)
          throw new Error("Enter a valid unsigned seed.");
        const calibrated = calibrateMean(model.portfolio, trained.config.pd);
        const effective =
          mode === "correlation"
            ? {
                ...SCENARIOS.Baseline,
                name: "Correlation comparison",
                rho: scenario.rho,
              }
            : scenario;
        const stressed =
          mode === "correlation"
            ? calibrated.probabilities
            : stressProbabilities(calibrated.probabilities, effective);
        const started = performance.now();
        w = addWorker(
          new Worker(
            new URL("../lib/credit-simulation-worker.ts", import.meta.url),
          ),
        );
        simulationWorker.current = w;
        w.onmessage = (e: MessageEvent) => {
          if (!active) return;
          if (e.data.type === "progress") {
            setProgress(e.data.done);
            setElapsed(performance.now() - started);
          }
          if (e.data.type === "complete") {
            setDeal((d) => ({
              ...d,
              lag: effective.lag,
              prepay: effective.prepay,
            }));
            setRun({
              base: e.data.result.base,
              stress: e.data.result.stress,
              scenario: effective,
              model: model.name,
              paths,
              seed,
              offset: calibrated.offset,
              probabilities: calibrated.probabilities,
              stressedProbabilities: stressed,
              executedAt: new Date().toISOString(),
              runtimeMs: performance.now() - started,
              mode,
            });
            setSimulating(false);
            setSimulationPaused(false);
            simulationWorker.current = null;
            setProgress(paths);
            stop(w);
            onRun("Mortgage simulation completed · " + paths + " draws");
          }
          if (e.data.type === "error") {
            setError(e.data.error);
            setSimulating(false);
            stop(w);
          }
        };
        w.onerror = () => {
          setError("Credit simulation failed.");
          setSimulating(false);
          stop(w);
        };
        w.postMessage({
          loans: trained.portfolio,
          base: calibrated.probabilities,
          stress: stressed,
          scenario: effective,
          paths,
          seed,
        });
      } catch (e) {
        setError((e as Error).message);
        setSimulating(false);
      }
    }, 350);
    return () => {
      active = false;
      simulationWorker.current = null;
      clearTimeout(timer);
      stop(w);
    };
    // onRun is a notification callback and does not affect the calculation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    trained,
    model,
    scenario,
    paths,
    seed,
    mode,
    training,
    simulationEnabled,
    simulationRevision,
  ]);
  const loadFile = async (f: File) => {
    try {
      if (f.size > 30000000) throw new Error("CSV exceeds 30 MB.");
      const bytes = await f.arrayBuffer(),
        loans = parseMortgageCsv(new TextDecoder().decode(bytes));
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      )
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("");
      setImported(loans);
      setSource({ name: f.name, sha256: hash, imported: true });
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const project = () => {
    if (!trained || !run) return;
    try {
      validateDeal(deal, trained.quality.balance);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    setProjecting(true);
    setRows(null);
    setError("");
    const w = addWorker(
      new Worker(new URL("../lib/deal-projection-worker.ts", import.meta.url)),
    );
    projectionWorker.current = w;
    w.onmessage = (e: MessageEvent) => {
      if (e.data.type === "complete") {
        setRows(e.data.rows);
        setProjecting(false);
        projectionWorker.current = null;
        stop(w);
        onRun("Mortgage cash flow projection completed");
      } else if (e.data.type === "error") {
        setError(e.data.error);
        setProjecting(false);
        projectionWorker.current = null;
        stop(w);
      }
    };
    w.onerror = () => {
      setError("Projection failed.");
      setProjecting(false);
      projectionWorker.current = null;
      stop(w);
    };
    w.postMessage({
      loans: trained.portfolio,
      pds: run.stressedProbabilities,
      recovery: run.scenario.recovery,
      config: deal,
    });
  };
  const searchReverse = () => {
    if (!trained || !run) return;
    setSearching(true);
    setReverse(null);
    setError("");
    const w = addWorker(
      new Worker(new URL("../lib/reverse-stress-worker.ts", import.meta.url)),
    );
    reverseWorker.current = w;
    w.onmessage = (e: MessageEvent) => {
      if (e.data.type === "complete") {
        setReverse(e.data);
        setSearching(false);
        reverseWorker.current = null;
        stop(w);
        onRun("Reverse stress search completed");
      } else if (e.data.type === "error") {
        setError(e.data.error);
        setSearching(false);
        reverseWorker.current = null;
        stop(w);
      }
    };
    w.onerror = () => {
      setError("Reverse search failed.");
      setSearching(false);
      reverseWorker.current = null;
      stop(w);
    };
    w.postMessage({
      variable: reverseVar,
      target: reverseTarget,
      loans: trained.portfolio,
      base: run.probabilities,
      scenario: run.scenario,
      deal,
      seed,
    });
  };
  const save = () => {
    if (!trained || !run) return;
    const r = serializeRun(trained, run, experimentName, notes, conclusion, {
      deal,
      decision: { threshold, fnCost, fpCost, capacity },
      responses,
    });
    setRecords((a) => [r, ...a].slice(0, 30));
    onRun("Saved mortgage experiment " + r.name);
  };
  const restore = (r: ExperimentRecord) => {
    if (r.source?.imported && source?.sha256 !== r.source.sha256) {
      setError(
        "Import the matching historical CSV before restoring this experiment.",
      );
      return;
    }
    setConfig(r.config);
    setOptions(r.options);
    setScenario(r.scenario);
    setSelected(r.model);
    setPaths(r.paths);
    setSeed(r.seed);
    setMode(r.mode);
    setNotes(r.notes);
    setConclusion(r.conclusion);
    setExperimentName(r.name);
    setResponses(r.responses || {});
    if (r.decision) {
      setThreshold(r.decision.threshold);
      setFnCost(r.decision.fnCost);
      setFpCost(r.decision.fpCost);
      setCapacity(r.decision.capacity);
    }
    const history = r.source?.imported ? imported : null,
      origin = r.source?.imported ? source : undefined;
    if (!history) {
      setImported(null);
      setSource(undefined);
    }
    startTraining(r.config, r.options, history, origin, r.deal);
    setTab("Simulation");
  };
  const importRecord = async (f: File) => {
    try {
      const r = readExperiment(JSON.parse(await f.text()));
      setRecords((a) => [r, ...a].slice(0, 30));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const findings = useMemo(
    () =>
      trained && run && model
        ? reviewResearch(trained, run, model, threshold, rows)
        : [],
    [trained, run, model, threshold, rows],
  );
  const hyp = useMemo(
    () =>
      hypotheses(trained, run, model, fnCost, fpCost, capacity, deal, checks),
    [trained, run, model, fnCost, fpCost, capacity, deal, checks],
  );
  const comparison = useMemo(
    () =>
      run
        ? Array.from({ length: 101 }, (_, i) => ({
            percentile: i,
            Baseline: run.base.losses[Math.floor(((run.paths - 1) * i) / 100)],
            Stress: run.stress.losses[Math.floor(((run.paths - 1) * i) / 100)],
          }))
        : [],
    [run],
  );
  const simulationPlot = useMemo(() => {
    if (!run) return [];
    if (simulationView === "Convergence")
      return run.stress.convergence.map((p) => ({
        count: p.count,
        Mean: p.mean,
        Expected: run.stress.expected,
      }));
    if (
      simulationView === "Histogram" ||
      simulationView === "Tail distribution"
    ) {
      const losses = run.stress.losses,
        start = simulationView === "Tail distribution" ? run.stress.p95 : 0;
      const end = losses[losses.length - 1],
        width = (end - start) / 20 || 1;
      const bins = Array.from({ length: 20 }, (_, i) => ({
        loss: Math.round(start + width * i),
        Draws: 0,
      }));
      for (const v of losses)
        if (v >= start)
          bins[Math.min(19, Math.floor((v - start) / width))].Draws++;
      return bins;
    }
    return Array.from({ length: 101 }, (_, i) => ({
      percentile: i,
      Probability: i / 100,
    }));
  }, [run, simulationView]);
  const [sample, setSample] = useState(0);
  const [samplePlaying, setSamplePlaying] = useState(false);
  const [playbackMs, setPlaybackMs] = useState(1000);
  const simulationChart = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!samplePlaying || !run) return;
    const timer = setInterval(
      () => setSample((i) => (i + 1) % run.stress.samples.length),
      playbackMs,
    );
    return () => clearInterval(timer);
  }, [samplePlaying, run, playbackMs]);
  const scenarioChange = (key: keyof MacroScenario, v: number) =>
    setScenario((s) => ({ ...s, name: "Custom", [key]: v }));
  const presentationSlides = [
    [
      REPORT_TITLE,
      "How do macroeconomic conditions affect mortgage defaults, portfolio losses and structured finance resilience?",
    ],
    [
      "Data and methodology",
      trained
        ? `${trained.quality.count.toLocaleString()} synthetic mortgages. ${trained.split.train.toLocaleString()} training observations. ${selected} estimates 12-month default.`
        : "Run the case to populate the research session.",
    ],
    [
      "Economic transmission",
      run
        ? `${run.scenario.name}: baseline mean PD ${pct(run.probabilities.reduce((a, b) => a + b, 0) / run.probabilities.length)}; stressed ${pct(run.stressedProbabilities.reduce((a, b) => a + b, 0) / run.stressedProbabilities.length)}.`
        : "Run a scenario to inspect the transmission.",
    ],
    [
      "Portfolio losses",
      run
        ? `Baseline p99 ${usd(run.base.p99)}; stress p99 ${usd(run.stress.p99)}.`
        : "Simulation pending.",
    ],
    [
      "Capital structure",
      run
        ? allocateLoss(run.stress.p99, deal.tranches)
            .map((t) => t.name + " " + usd(t.loss))
            .join(" · ")
        : "Run the case first.",
    ],
    [
      "Validation and limitations",
      findings.length
        ? findings
            .filter((f) => f.severity !== "Pass")
            .map((f) => f.name + ": " + f.evidence)
            .join(" ")
        : "Synthetic data and assumed macro sensitivities limit conclusions.",
    ],
    [
      "Research conclusion",
      conclusion ||
        "Record an analyst conclusion after reviewing the evidence.",
    ],
  ];
  const traceDetails: Record<string, string> = {
    "Expected loss":
      "EL = Σ EADᵢ × PDᵢ × (1 − recovery). Uses the active loan probabilities and balances.",
    "99th percentile":
      "Sort all simulated portfolio losses and select floor((N − 1) × 0.99).",
    "Unexpected loss":
      "Standard deviation of simulated portfolio losses, using N as the denominator.",
    "Senior attachment": `Senior principal first absorbs loss above ${usd(seniorAttachment(deal.tranches))}, the sum of subordinate principal. This excludes excess spread and reserve protection.`,
  };
  const inspectorDialog = useRef<HTMLDialogElement>(null);
  const presentationDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (trace) inspectorDialog.current?.showModal();
  }, [trace]);
  useEffect(() => {
    if (presentation) presentationDialog.current?.showModal();
  }, [presentation]);
  const reportReady = !!(trained && run && model);
  return (
    <section
      id="mortgage-lab"
      className="research-card mortgage-lab"
      aria-label="Mortgage research laboratory"
    >
      {tab === "Overview" ? (
        <div className="research-hero">
          <div className="hero-content">
            <div className="hero-eyebrow">
              <span /> FLAGSHIP QUANTITATIVE RESEARCH
            </div>
            <h1>
              Mortgage credit
              <br />
              <em>research</em>
            </h1>
            <p>
              Explore how economic shocks move through borrower risk, portfolio
              losses and structured finance.
            </p>
            <div className="hero-actions">
              <button
                className="hero-launch"
                disabled={training}
                onClick={() => startTraining()}
                onPointerMove={(e) => {
                  if (
                    e.pointerType !== "mouse" ||
                    window.matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                  )
                    return;
                  const r = e.currentTarget.getBoundingClientRect();
                  e.currentTarget.style.setProperty(
                    "--mx",
                    `${(e.clientX - r.left - r.width / 2) * 0.07}px`,
                  );
                  e.currentTarget.style.setProperty(
                    "--my",
                    `${(e.clientY - r.top - r.height / 2) * 0.1}px`,
                  );
                }}
                onPointerLeave={(e) => {
                  e.currentTarget.style.removeProperty("--mx");
                  e.currentTarget.style.removeProperty("--my");
                }}
              >
                {training
                  ? "Fitting research models…"
                  : trained
                    ? "Refit research models"
                    : "Launch mortgage research"}{" "}
                <ArrowRight size={17} />
              </button>
              <button
                className="hero-secondary"
                onClick={() => setTab("Research")}
              >
                Review methodology <ArrowUpRight size={16} />
              </button>
            </div>
          </div>
          <TransmissionGraphic />
        </div>
      ) : (
        <div className="lab-page-heading">
          <div className="hero-eyebrow">
            <span /> MORTGAGE RESEARCH LAB
          </div>
          <h1>{tab}</h1>
          <p>{REPORT_TITLE}</p>
        </div>
      )}
      {(training || simulating) && (
        <div className="studio-monitor" role="status">
          <strong>{training ? stage : "Simulating correlated defaults"}</strong>
          {simulating && !training && (
            <>
              <progress value={progress} max={paths} />
              <small>
                {progress.toLocaleString()} / {paths.toLocaleString()} draws ·{" "}
                {selected} · seed {seed} · {(elapsed / 1000).toFixed(1)}s ·{" "}
                {Math.round(
                  progress / Math.max(0.001, elapsed / 1000),
                ).toLocaleString()}{" "}
                draws/s
              </small>
            </>
          )}
        </div>
      )}
      {error && (
        <p className="studio-warning" role="alert">
          {error} <button onClick={() => setError("")}>Dismiss</button>
        </p>
      )}
      {staleTraining && (
        <p className="studio-warning">
          Training inputs changed. Refit models to apply them.
        </p>
      )}
      {tab === "Overview" && (
        <div className="overview-content">
          <div className="overview-section-heading">
            <div>
              <div className="section-eyebrow">RESEARCH WORKFLOW</div>
              <h2>Explore the laboratory</h2>
            </div>
            <span className="session-badge">
              <i /> {trained ? "Session ready" : "Ready to launch"}
            </span>
          </div>
          <div className="workflow-grid">
            {(
              [
                [
                  "Data",
                  "Inspect the hypothetical mortgage portfolio and source records.",
                  Database,
                ],
                [
                  "Modeling",
                  "Compare credit models and review threshold decisions.",
                  BarChart3,
                ],
                [
                  "Simulation",
                  "Explore scenario losses across simulated outcomes.",
                  Waves,
                ],
                [
                  "Structured finance",
                  "Trace payment priorities and tranche exposure.",
                  Layers3,
                ],
                [
                  "Validation",
                  "Check model behavior and independent diagnostics.",
                  ShieldCheck,
                ],
                [
                  "Reports",
                  "Export findings with assumptions and limitations.",
                  FileText,
                ],
              ] as const
            ).map(([name, description, Icon]) => (
              <button
                key={name}
                className="workflow-card"
                onClick={() => setTab(name)}
              >
                <span className="workflow-icon">
                  <Icon size={21} strokeWidth={1.8} />
                </span>
                <ArrowUpRight className="workflow-arrow" size={17} />
                <strong>{name}</strong>
                <small>{description}</small>
              </button>
            ))}
          </div>
          {run && trained && (
            <>
              <div className="overview-section-heading">
                <div>
                  <div className="section-eyebrow">ACTIVE SESSION</div>
                  <h2>Research results</h2>
                </div>
              </div>
              <dl className="studio-metrics overview-metrics">
                <Metric
                  label="Portfolio balance"
                  value={usd(trained.quality.balance)}
                />
                <Metric
                  label="Stress expected loss"
                  value={usd(run.stress.expected)}
                  onClick={() => setTrace("Expected loss")}
                />
                <Metric
                  label="Stress p99"
                  value={usd(run.stress.p99)}
                  onClick={() => setTrace("99th percentile")}
                />
                <Metric
                  label="Senior attachment"
                  value={usd(seniorAttachment(deal.tranches))}
                  onClick={() => setTrace("Senior attachment")}
                />
              </dl>
              <Chart
                data={comparison}
                x="percentile"
                lines={["Baseline", "Stress"]}
                kind="line"
              />
            </>
          )}
          <p className="research-disclaimer">
            <ShieldCheck size={17} /> Mortgage observations and macro
            transmission coefficients are synthetic assumptions. The separate
            UCI card benchmark does not validate mortgage defaults.
          </p>
        </div>
      )}
      {tab === "Research" && (
        <div className="lab-stack">
          <h2>Research hypotheses</h2>
          <p>
            Each proposition separates model assumptions from empirical
            evidence. Status reflects the current run.
          </p>
          {hyp.map((h) => (
            <details className="studio-explanation" key={h.id}>
              <summary>
                {h.id} · {h.question} · {h.status}
              </summary>
              <p>Objective · {h.question}</p>
              <p>
                Required data · Dated borrower outcomes and relevant
                assumptions.
              </p>
              <p>Method · {h.method}</p>
              <p>
                H₀ · {h.nullHypothesis} H₁ · {h.alternative}
              </p>
              <p>
                Evidence · {h.evidence || "No applicable evidence in this run."}
              </p>
              <p>Uncertainty and limitations · {h.limitation}</p>
              <p>Conclusion · {h.status}</p>
            </details>
          ))}
        </div>
      )}
      {tab === "Data" && (
        <>
          <div className="studio-detail-grid">
            <label className="studio-field">
              Portfolio balance USD
              <input
                type="number"
                min="1000"
                value={config.balance}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, balance: +e.target.value }))
                }
              />
            </label>
            <label className="studio-field">
              Loan count
              <input
                type="number"
                min="10"
                max="20000"
                value={config.count}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, count: +e.target.value }))
                }
              />
            </label>
            <label className="studio-field">
              Portfolio seed
              <input
                type="number"
                min="0"
                value={config.seed}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, seed: +e.target.value }))
                }
              />
            </label>
            <label className="studio-field">
              Base annual PD %
              <input
                type="number"
                min=".01"
                max="99"
                step=".01"
                value={config.pd * 100}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, pd: +e.target.value / 100 }))
                }
              />
            </label>
            <label className="studio-field">
              Average mortgage rate %
              <input
                type="number"
                min="0"
                max="30"
                step=".1"
                value={config.rate * 100}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, rate: +e.target.value / 100 }))
                }
              />
            </label>
            <label className="studio-field">
              Average remaining months
              <input
                type="number"
                min="12"
                max="360"
                value={config.remaining}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, remaining: +e.target.value }))
                }
              />
            </label>
          </div>
          <DataExplorer
            session={trained}
            imported={imported}
            onImport={(f) => void loadFile(f)}
            onClear={() => {
              setImported(null);
              setSource(undefined);
            }}
          />
          {imported && (
            <p>
              Imported training source · {source?.name} · SHA-256{" "}
              {source?.sha256}. The case portfolio remains synthetic. Refit to
              use the imported cohorts.
            </p>
          )}
          {trained && (
            <button
              onClick={() =>
                download(
                  "synthetic-mortgage.json",
                  JSON.stringify(trained.portfolio),
                  "application/json",
                )
              }
            >
              Export synthetic loans JSON
            </button>
          )}
        </>
      )}
      {tab === "Modeling" && (
        <>
          <div className="studio-detail-grid">
            <label className="studio-field">
              L2 penalty · {options.penalty}
              <input
                type="range"
                min=".01"
                max="10"
                step=".01"
                value={options.penalty}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, penalty: +e.target.value }))
                }
              />
            </label>
            <label className="studio-field">
              Tree depth · {options.depth}
              <input
                type="range"
                min="1"
                max="8"
                value={options.depth}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, depth: +e.target.value }))
                }
              />
            </label>
            <label className="studio-field">
              Forest trees · {options.trees}
              <input
                type="range"
                min="5"
                max="100"
                value={options.trees}
                onChange={(e) =>
                  setOptions((o) => ({ ...o, trees: +e.target.value }))
                }
              />
            </label>
          </div>
          {trained && model ? (
            <ModelExplorer
              session={trained}
              model={model}
              select={setSelected}
              threshold={threshold}
              setThreshold={setThreshold}
              fnCost={fnCost}
              setFnCost={setFnCost}
              fpCost={fpCost}
              setFpCost={setFpCost}
              capacity={capacity}
              setCapacity={setCapacity}
            />
          ) : (
            <p>Launch research to fit the models.</p>
          )}
        </>
      )}
      {tab === "Simulation" && (
        <div className="lab-stack">
          <details className="studio-explanation">
            <summary>Public economic context</summary>
            <p>
              Snapshot retrieved {publicMacro.retrievedAt.slice(0, 10)}. These
              observations have different publication periods.
            </p>
            <p>
              <a href={publicMacro.unemployment.source}>
                {publicMacro.unemployment.name}
              </a>{" "}
              · {publicMacro.unemployment.value}% ·{" "}
              {publicMacro.unemployment.period}
            </p>
            <p>
              <a href={publicMacro.housing.source}>
                {publicMacro.housing.name}
              </a>{" "}
              · {publicMacro.housing.value}% · {publicMacro.housing.period}
            </p>
            <button
              onClick={() =>
                setScenario({
                  ...SCENARIOS.Baseline,
                  name: "Public context / assumed GDP",
                  unemployment: publicMacro.unemployment.value,
                  housing: publicMacro.housing.value,
                })
              }
            >
              Apply observed unemployment and housing
            </button>
            <p>
              GDP, rates, recovery and correlation remain baseline assumptions.
              Macro transmission coefficients remain hypothetical.
            </p>
          </details>
          <h2>Economic scenario laboratory</h2>
          <label className="studio-field">
            Scenario preset
            <select
              value={
                Object.keys(SCENARIOS).find(
                  (k) => SCENARIOS[k].name === scenario.name,
                ) || "Custom"
              }
              onChange={(e) => {
                if (SCENARIOS[e.target.value])
                  setScenario({ ...SCENARIOS[e.target.value] });
              }}
            >
              {Object.keys(SCENARIOS).map((k) => (
                <option key={k}>{k}</option>
              ))}
              <option>Custom</option>
            </select>
          </label>
          <div className="studio-detail-grid">
            {(
              [
                ["unemployment", "Unemployment %", 0, 20, 0.5, 1],
                ["gdp", "GDP growth %", -10, 10, 0.5, 1],
                ["housing", "Housing change %", -50, 20, 1, 1],
                ["rates", "Rate shock bps", -500, 500, 25, 1],
                ["recovery", "Recovery %", 0, 100, 1, 100],
                ["rho", "Asset correlation %", 0, 90, 1, 100],
                ["recoverySpread", "Recovery half-range %", 0, 40, 1, 100],
                ["lag", "Recovery lag months", 0, 36, 1, 1],
                ["prepay", "Annual prepayment %", 0, 30, 1, 100],
              ] as const
            ).map(([k, label, min, max, step, scale]) => (
              <label key={k} className="studio-field">
                {label} · {(scenario[k] * scale).toFixed(1)}
                <input
                  type="range"
                  min={min}
                  max={max}
                  step={step}
                  value={scenario[k] * scale}
                  onChange={(e) => scenarioChange(k, +e.target.value / scale)}
                />
              </label>
            ))}
          </div>
          <div className="studio-actions">
            <label>
              Comparison
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as typeof mode)}
              >
                <option value="stress">Economic stress</option>
                <option value="correlation">Correlation only</option>
              </select>
            </label>
            <label>
              Draws
              <select value={paths} onChange={(e) => setPaths(+e.target.value)}>
                {[100, 1000, 10000, 50000, 100000].map((n) => (
                  <option key={n} value={n}>
                    {n.toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Seed
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(+e.target.value)}
              />
            </label>
          </div>
          <p>
            Assumed log-odds shift · {macroShift(scenario).toFixed(3)}.
            Coefficients are illustrative, not estimated from historical
            mortgages.
          </p>
          <div className="studio-actions">
            <button
              disabled={!trained || simulating}
              onClick={() => {
                setSimulationEnabled(true);
                setSimulationRevision((n) => n + 1);
              }}
            >
              {run ? "Replay same seed" : "Run simulation"}
            </button>
            <button
              disabled={!simulating}
              onClick={() => {
                setSimulationEnabled(false);
                setSimulating(false);
                setRun(null);
                setProgress(0);
              }}
            >
              Cancel simulation
            </button>
            <button
              disabled={!simulating || !simulationWorker.current}
              onClick={() => {
                simulationWorker.current?.postMessage({
                  control: simulationPaused ? "resume" : "pause",
                });
                setSimulationPaused(!simulationPaused);
              }}
            >
              {simulationPaused ? "Resume" : "Pause"}
            </button>
            {simulating && (
              <span role="status">
                {progress.toLocaleString()} / {paths.toLocaleString()} draws
                completed
              </span>
            )}
          </div>
          {run && trained && (
            <>
              <dl className="studio-metrics">
                {[
                  ["Expected loss", run.base.expected, run.stress.expected],
                  ["Unexpected loss", run.base.std, run.stress.std],
                  ["p99 loss", run.base.p99, run.stress.p99],
                  ["Expected shortfall 99", run.base.es99, run.stress.es99],
                ].map(([label, a, b]) => (
                  <Metric
                    key={String(label)}
                    label={String(label)}
                    value={usd(Number(b))}
                    onClick={() =>
                      setTrace(
                        label === "p99 loss"
                          ? "99th percentile"
                          : label === "Expected loss"
                            ? "Expected loss"
                            : "Unexpected loss",
                      )
                    }
                  />
                ))}
              </dl>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Loss statistic</th>
                      <th>Baseline</th>
                      <th>Comparison</th>
                      <th>Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ["Mean", "mean"],
                        ["Standard deviation", "std"],
                        ["Median", "p50"],
                        ["p90", "p90"],
                        ["p95", "p95"],
                        ["p99", "p99"],
                        ["p99.9", "p999"],
                        ["ES99", "es99"],
                        ["Mean standard error", "se"],
                      ] as const
                    ).map(([label, k]) => (
                      <tr key={k}>
                        <td>{label}</td>
                        <td>{usd(run.base[k])}</td>
                        <td>{usd(run.stress[k])}</td>
                        <td>{usd(run.stress[k] - run.base[k])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <label className="studio-field">
                Visualization
                <select
                  value={simulationView}
                  onChange={(e) => setSimulationView(e.target.value)}
                >
                  {[
                    "Quantiles",
                    "Histogram",
                    "Tail distribution",
                    "Cumulative probability",
                    "Convergence",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <div ref={simulationChart} className="mortgage-simulation-chart">
                <button
                  onClick={() =>
                    void simulationChart.current
                      ?.requestFullscreen()
                      .catch(() => setError("Full screen is unavailable."))
                  }
                >
                  Full screen chart
                </button>
                {simulationView === "Quantiles" ? (
                  <Chart
                    data={comparison}
                    x="percentile"
                    lines={["Baseline", "Stress"]}
                    kind="line"
                  />
                ) : simulationView === "Cumulative probability" ? (
                  <Chart
                    data={comparison}
                    x="Stress"
                    lines={["percentile"]}
                    kind="line"
                  />
                ) : simulationView === "Convergence" ? (
                  <Chart
                    data={simulationPlot}
                    x="count"
                    lines={["Mean", "Expected"]}
                    kind="line"
                  />
                ) : (
                  <Chart
                    data={simulationPlot}
                    x="loss"
                    lines={["Draws"]}
                    kind="bar"
                  />
                )}
              </div>
              <p>
                {run.paths * 0.001 < 100
                  ? "Warning · p99.9 has fewer than 100 expected tail draws. "
                  : ""}
                {run.paths.toLocaleString()} draws per scenario ·{" "}
                {run.runtimeMs.toFixed(0)} ms · common random numbers.
              </p>
              <label className="studio-field">
                Stress loss threshold USD
                <input
                  type="number"
                  min={0}
                  value={lossThreshold}
                  onChange={(e) =>
                    setLossThreshold(Math.max(0, +e.target.value))
                  }
                />
                <span>
                  {pct(
                    run.stress.losses.filter((v) => v > lossThreshold).length /
                      run.paths,
                  )}
                </span>
              </label>
              <p>
                Mean baseline PD{" "}
                {pct(
                  run.probabilities.reduce((a, b) => a + b, 0) /
                    run.probabilities.length,
                )}{" "}
                · comparison{" "}
                {pct(
                  run.stressedProbabilities.reduce((a, b) => a + b, 0) /
                    run.stressedProbabilities.length,
                )}
                .
              </p>
              <label className="studio-field">
                Inspect outcome
                <select
                  value={sample}
                  onChange={(e) => setSample(+e.target.value)}
                >
                  {run.stress.samples.map((s, i) => (
                    <option key={i} value={i}>
                      {i === run.stress.samples.length - 1
                        ? "Worst observed"
                        : "Draw " + (s.index + 1)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="studio-actions">
                <button onClick={() => setSamplePlaying((v) => !v)}>
                  {samplePlaying ? "Pause playback" : "Play retained outcomes"}
                </button>
                <button
                  onClick={() => {
                    setSamplePlaying(false);
                    setSample((i) => (i + 1) % run.stress.samples.length);
                  }}
                >
                  Step forward
                </button>
                <button
                  onClick={() => {
                    setSample(0);
                    setSamplePlaying(true);
                  }}
                >
                  Replay outcomes
                </button>
                <label>
                  Playback speed{" "}
                  <select
                    value={playbackMs}
                    onChange={(e) => setPlaybackMs(+e.target.value)}
                  >
                    <option value={2000}>0.5×</option>
                    <option value={1000}>1×</option>
                    <option value={500}>2×</option>
                  </select>
                </label>
              </div>
              <small>
                Playback cycles through the five stored draws and the worst
                observed draw. All draws contribute to statistics.
              </small>
              {run.stress.samples[sample] && (
                <p>
                  Loss {usd(run.stress.samples[sample].loss)} ·{" "}
                  {run.stress.samples[sample].defaults} defaults · recovery{" "}
                  {pct(run.stress.samples[sample].recovery)} · first default IDs{" "}
                  {run.stress.samples[sample].ids.join(", ")}.
                </p>
              )}
              <button onClick={() => exportLossCsv(run)}>
                Export loss quantiles CSV
              </button>
            </>
          )}
        </div>
      )}
      {tab === "Structured finance" && (
        <div className="lab-stack">
          {trained && run ? (
            <>
              <DealExplorer
                session={trained}
                run={run}
                deal={deal}
                setDeal={(d) => {
                  setDeal(d);
                  setRows(null);
                  setReverse(null);
                }}
                rows={rows}
                onProject={project}
                busy={projecting}
              />
              {rows && (
                <button onClick={() => exportDealCsv(rows, deal)}>
                  Export monthly schedule CSV
                </button>
              )}
              <h2>When Does the Capital Structure Break?</h2>
              <p>
                Reverse search checks a grid before bisection. Tail searches use
                500 common draws per point and are exploratory.
              </p>
              <label className="studio-field">
                Stress variable
                <select
                  value={reverseVar}
                  onChange={(e) => {
                    setReverseVar(e.target.value as ReverseVariable);
                    setReverse(null);
                  }}
                >
                  {[
                    "Default odds",
                    "Recovery",
                    "Portfolio loss",
                    "Correlation",
                    "Prepayment",
                    "Recovery lag",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="studio-field">
                Target outcome
                <select
                  value={reverseTarget}
                  onChange={(e) => {
                    setReverseTarget(e.target.value as ReverseTarget);
                    setReverse(null);
                  }}
                >
                  {[
                    "Senior first loss",
                    "Junior first loss",
                    "Equity fully impaired",
                    "Reserve depleted",
                    "Interest coverage breach",
                  ].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <button disabled={searching} onClick={searchReverse}>
                {searching ? "Searching…" : "Run reverse stress test"}
              </button>
              {reverse && (
                <>
                  <p>
                    {reverse.basis} · {reverse.method} · Monotonic grid{" "}
                    {reverse.monotonic ? "yes" : "no"}.
                  </p>
                  <p>
                    Critical input ·{" "}
                    {reverse.value == null
                      ? "No crossing in search range"
                      : reverse.value.toPrecision(5)}{" "}
                    · outcome {reverse.outcome?.toPrecision(5) ?? "—"}.
                  </p>
                  <p>
                    Starting input ·{" "}
                    {reverse.starting?.toPrecision(5) ?? "Not defined"} · change{" "}
                    {reverse.distance?.toPrecision(5) ?? "—"} · target{" "}
                    {reverse.target}.
                  </p>
                  <Chart
                    data={reverse.points}
                    x="x"
                    lines={["y"]}
                    kind="line"
                    height={200}
                  />
                </>
              )}
            </>
          ) : (
            <p>Run the research case before building the deal.</p>
          )}
        </div>
      )}
      {tab === "Validation" && (
        <div className="lab-stack">
          <h2>Independent validation center</h2>
          {trained && run && model ? (
            <>
              <button disabled={validating} onClick={validate}>
                {validating ? "Checking…" : "Run independent checks"}
              </button>
              {checks && (
                <div className="studio-panel">
                  <strong>
                    {checks.filter((c) => c.status === "Pass").length} passed ·{" "}
                    {checks.filter((c) => c.status === "Warning").length}{" "}
                    warnings ·{" "}
                    {checks.filter((c) => c.status === "Fail").length} failed
                  </strong>
                  {checks.map((c) => (
                    <p key={c.id}>
                      <b>
                        {c.id} · {c.status} · {c.name}
                      </b>
                      <br />
                      {c.evidence}
                    </p>
                  ))}
                </div>
              )}
              {findings.map((f) => (
                <div className="studio-panel" key={f.name}>
                  <strong>
                    {f.severity} · {f.name}
                  </strong>
                  <p>{f.evidence}</p>
                  <small>{f.investigation}</small>
                </div>
              ))}
            </>
          ) : (
            <p>Run the case to evaluate live validation checks.</p>
          )}
          <BaselineInvestigation onResult={setBaseline} />
          {baseline && (
            <dl className="studio-metrics">
              {Object.entries(baseline).map(([k, v]) => (
                <Metric key={k} label={k} value={v.toFixed(4)} />
              ))}
            </dl>
          )}
        </div>
      )}
      {tab === "Reviewer" && (
        <div className="lab-stack">
          <h2>Independent model reviewer</h2>
          <p>
            Deterministic checks inspect calculated evidence. Analyst responses
            are stored with this session.
          </p>
          {findings.length ? (
            findings.map((f) => (
              <div className="studio-panel" key={f.name}>
                <strong>
                  {f.severity} · {f.name}
                </strong>
                <p>{f.evidence}</p>
                <p>{f.investigation}</p>
                <label className="studio-field">
                  Resolution
                  <select
                    value={responses[f.name] || "Open"}
                    onChange={(e) =>
                      setResponses((a) => ({ ...a, [f.name]: e.target.value }))
                    }
                  >
                    <option>Open</option>
                    <option>Investigating</option>
                    <option>Reviewed</option>
                  </select>
                </label>
              </div>
            ))
          ) : (
            <p>Run the case to generate findings.</p>
          )}
        </div>
      )}
      {tab === "Experiments" && (
        <div className="lab-stack">
          <h2>Experiment tracker</h2>
          <label className="studio-field">
            Research investigation
            <select
              value={experimentName}
              onChange={(e) => setExperimentName(e.target.value)}
            >
              {EXPERIMENTS.map(([id, name]) => (
                <option key={id} value={name}>
                  {id} · {name}
                </option>
              ))}
            </select>
          </label>
          <p>
            Templates are marked completed only after a run is saved. Names
            describe the analyst’s chosen investigation.
          </p>
          <button disabled={!reportReady} onClick={save}>
            Save active experiment
          </button>
          <label className="studio-field">
            Import experiment JSON
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importRecord(f);
              }}
            />
          </label>
          {records.length >= 2 && (
            <div className="studio-panel">
              <h3>Compare saved experiments</h3>
              {([0, 1] as const).map((i) => (
                <label className="studio-field" key={i}>
                  Experiment {i + 1}
                  <select
                    value={compareIds[i] || records[i].id}
                    onChange={(e) =>
                      setCompareIds((ids) =>
                        i === 0
                          ? [e.target.value, ids[1]]
                          : [ids[0], e.target.value],
                      )
                    }
                  >
                    {records.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} · {r.executedAt}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
              {(() => {
                const a = records.find(
                  (r) => r.id === (compareIds[0] || records[0].id),
                );
                const b = records.find(
                  (r) => r.id === (compareIds[1] || records[1].id),
                );
                return a && b ? (
                  <p>
                    Stress expected loss {usd(a.results.stressMean)} →{" "}
                    {usd(b.results.stressMean)} · change{" "}
                    {usd(b.results.stressMean - a.results.stressMean)}. Stress
                    p99 change {usd(b.results.stressP99 - a.results.stressP99)}.
                  </p>
                ) : null;
              })()}
            </div>
          )}
          {records.map((r) => (
            <div className="studio-panel" key={r.id}>
              <strong>{r.name}</strong>
              <p>
                {r.executedAt} · {r.model} · seed {r.seed}
              </p>
              <p>Stress p99 {usd(r.results.stressP99)}</p>
              <div className="studio-actions">
                <button onClick={() => restore(r)}>Reproduce</button>
                <button
                  onClick={() =>
                    download(
                      "mortgage-experiment.json",
                      JSON.stringify(r, null, 2),
                      "application/json",
                    )
                  }
                >
                  Export JSON
                </button>
                <button
                  onClick={() =>
                    setRecords((a) => a.filter((x) => x.id !== r.id))
                  }
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {tab === "Reports" && (
        <div className="lab-stack">
          <h2>Research report</h2>
          <label className="studio-field">
            Analyst notes
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label className="studio-field">
            Research conclusion
            <textarea
              value={conclusion}
              onChange={(e) => setConclusion(e.target.value)}
            />
          </label>
          <div className="studio-actions">
            <button
              disabled={!reportReady}
              onClick={() => {
                if (trained && run && model)
                  void downloadMortgageReport(
                    trained,
                    run,
                    model,
                    deal,
                    rows,
                    notes + "\n" + conclusion,
                    { threshold, fnCost, fpCost, capacity, checks, reverse },
                  ).catch(() => setError("PDF export failed."));
              }}
            >
              Download research PDF
            </button>
            <button disabled={!reportReady} onClick={save}>
              Save experiment
            </button>
            <button disabled={!run} onClick={() => run && exportLossCsv(run)}>
              Loss CSV
            </button>
            <button
              disabled={!rows}
              onClick={() => rows && exportDealCsv(rows, deal)}
            >
              Schedule CSV
            </button>
          </div>
          <p>
            Independent research. Unaffiliated with KBRA. No official rating or
            investment recommendation.
          </p>
        </div>
      )}
      {trace && (
        <dialog
          ref={inspectorDialog}
          className="studio-panel trace-drawer"
          onCancel={() => setTrace(null)}
          onClick={(e) => {
            if (e.target === e.currentTarget) setTrace(null);
          }}
          aria-label="Calculation inspector"
        >
          <button onClick={() => setTrace(null)}>Close inspector</button>
          <h3>{trace}</h3>
          <p>{traceDetails[trace]}</p>
          <a href="https://github.com/AdityaKanthManne/KBRA_Research_Assistant/blob/main/frontend/lib/credit-transmission.ts">
            Calculation source
          </a>
        </dialog>
      )}
      {presentation && (
        <dialog
          ref={presentationDialog}
          className="presentation-overlay"
          onCancel={onExitPresentation}
          aria-label="Mortgage research presentation"
        >
          <div className="presentation-inner">
            <div className="research-kicker">
              RESEARCH WALKTHROUGH · {presentStep + 1} /{" "}
              {presentationSlides.length}
            </div>
            <h1>{presentationSlides[presentStep][0]}</h1>
            <p>{presentationSlides[presentStep][1]}</p>
            <div className="studio-actions">
              {!trained && (
                <button disabled={training} onClick={() => startTraining()}>
                  {training ? "Launching…" : "Launch research case"}
                </button>
              )}
              {presentStep === presentationSlides.length - 1 && (
                <button
                  onClick={() => {
                    onExitPresentation();
                    setTab("Reports");
                  }}
                >
                  Open research report
                </button>
              )}
              <button
                disabled={presentStep === 0}
                onClick={() => setPresentStep((s) => s - 1)}
              >
                Previous
              </button>
              <button
                disabled={presentStep === presentationSlides.length - 1}
                onClick={() => setPresentStep((s) => s + 1)}
              >
                Next
              </button>
              <button onClick={onExitPresentation}>Exit presentation</button>
            </div>
          </div>
        </dialog>
      )}
    </section>
  );
}
function BaselineInvestigation({
  onResult,
}: {
  onResult: (r: {
    accuracy: number;
    recall: number;
    precision: number;
    f1: number;
    cost: number;
    tp: number;
    tn: number;
    fp: number;
    fn: number;
  }) => void;
}) {
  const [status, setStatus] = useState("");
  const [predictions, setPredictions] = useState<
    CreditFit["predictions"] | null
  >(null);
  const [cutoff, setCutoff] = useState(0.5),
    [fnPrice, setFnPrice] = useState(5),
    [fpPrice, setFpPrice] = useState(1);
  const diagnostic = predictions
    ? thresholdMetrics(predictions, cutoff, fnPrice)
    : null;
  const fit = async () => {
    setStatus("Fitting original synthetic delinquency model");
    try {
      const { assetPath } = await import("@/lib/deployment");
      const response = await fetch(assetPath("/demo/dataset.json"));
      if (!response.ok) throw new Error("Baseline data unavailable.");
      const data = await response.json();
      const w = new Worker(
        new URL("../lib/credit-studio-worker.ts", import.meta.url),
      );
      w.onmessage = async (e: MessageEvent) => {
        if (e.data.type === "complete") {
          setPredictions(e.data.fit.predictions);
          const d = thresholdMetrics(e.data.fit.predictions, 0.5, 5);
          onResult({
            ...d,
            accuracy: (d.tp + d.tn) / e.data.fit.predictions.length,
          });
          setStatus(
            "Original implementation evaluated at threshold 0.50. Compare the observed counts with the supplied reference below.",
          );
          w.terminate();
        } else if (e.data.type === "error") {
          setStatus(e.data.error);
          w.terminate();
        }
      };
      w.onerror = () => {
        setStatus("Baseline worker failed.");
        w.terminate();
      };
      w.postMessage({ data, regularization: 1 });
    } catch (e) {
      setStatus((e as Error).message);
    }
  };
  return (
    <div className="studio-panel">
      <h3>Why High Classification Accuracy Can Conceal Credit Risk</h3>
      <p>
        Reproduce the original synthetic 90-day delinquency model. This target
        differs from mortgage default.
      </p>
      <button onClick={() => void fit()}>Reproduce original baseline</button>
      <p role="status">{status}</p>
      <p>
        Supplied reference at 0.50 · TP 3, TN 452, FP 4, FN 43 · cost 219 units.
      </p>
      {diagnostic && (
        <>
          <label className="studio-field">
            Exploratory threshold · {cutoff.toFixed(2)}
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={cutoff}
              onChange={(e) => setCutoff(+e.target.value)}
            />
          </label>
          <label className="studio-field">
            False-negative cost
            <input
              type="number"
              min="0"
              value={fnPrice}
              onChange={(e) => setFnPrice(Math.max(0, +e.target.value))}
            />
          </label>
          <label className="studio-field">
            False-positive cost
            <input
              type="number"
              min="0"
              value={fpPrice}
              onChange={(e) => setFpPrice(Math.max(0, +e.target.value))}
            />
          </label>
          <p>
            TP {diagnostic.tp} · TN {diagnostic.tn} · FP {diagnostic.fp} · FN{" "}
            {diagnostic.fn} · review workload {diagnostic.workload}.
          </p>
          <p>
            Precision {pct(diagnostic.precision)} · recall{" "}
            {pct(diagnostic.recall)} · cost{" "}
            {diagnostic.fn * fnPrice + diagnostic.fp * fpPrice} units.
          </p>
          <small>
            This original holdout exploration is descriptive. Use the Modeling
            tab for validation-selected thresholds.
          </small>
        </>
      )}
    </div>
  );
}
