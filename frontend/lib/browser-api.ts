/** Static-host transport: immutable browser-local runs and real client-side models. */
import type { Company, CompanyOption, Report, Run } from "./api";
import type { DemoDataset, Result } from "./browser-models";
import { assetPath } from "./deployment";
const DB_NAME = "credit-workbench-pages-v1";
let datasetPromise: Promise<DemoDataset> | undefined;
function dataset() {
  return (datasetPromise ??= fetch(assetPath("/demo/dataset.json"))
    .then((r) => {
      if (!r.ok)
        throw new Error(
          "The public demo dataset could not be loaded. Reload with a network connection.",
        );
      return r.json() as Promise<DemoDataset>;
    })
    .catch((e) => {
      datasetPromise = undefined;
      throw e;
    }));
}
function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      for (const name of ["runs", "snapshots", "reports"])
        req.result.createObjectStore(name, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(
        new Error(
          "Browser storage unavailable. Allow site storage to save research runs.",
        ),
      );
  });
}
async function read<T>(store: string, id?: string): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(store),
        request = id
          ? transaction.objectStore(store).get(id)
          : transaction.objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result as T);
      request.onerror = () =>
        reject(new Error("Could not read browser research storage."));
    });
  } finally {
    db.close();
  }
}
async function write(items: { store: string; value: unknown }[]) {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(
        [...new Set(items.map((i) => i.store))],
        "readwrite",
      );
      for (const i of items) {
        const store = transaction.objectStore(i.store);
        if (i.store === "snapshots") store.put(i.value);
        else store.add(i.value);
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(
          new Error(
            "Browser storage could not save this run. Export older results or free site storage, then retry.",
          ),
        );
      transaction.onabort = () =>
        reject(
          new Error(
            "Research run was not saved; browser storage transaction was aborted.",
          ),
        );
    });
  } finally {
    db.close();
  }
}
function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => JSON.stringify(k) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
async function sha(value: unknown) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonical(value)),
  );
  return Array.from(new Uint8Array(bytes), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
}
function id(prefix: string) {
  return (
    prefix +
    "-" +
    crypto.randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase()
  );
}
function execute(
  model: string,
  data: DemoDataset,
  config: Record<string, unknown>,
) {
  return new Promise<Result>((resolve, reject) => {
    const worker = new Worker(new URL("./model-worker.ts", import.meta.url));
    const timer = setTimeout(() => {
      worker.terminate();
      reject(
        new Error(
          "Browser calculation exceeded 90 seconds. Try fewer paths or a shorter horizon.",
        ),
      );
    }, 90000);
    const finish = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = ({ data }) => {
      finish();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => {
      finish();
      reject(
        new Error(
          "The calculation worker could not run. Reload the page and retry.",
        ),
      );
    };
    worker.postMessage({ model, data, config });
  });
}
async function savedRun(id: string) {
  const run = await read<Run | undefined>("runs", id);
  if (!run) throw new Error("Research run not found in this browser.");
  return run;
}
async function runModel(model: string, config: Record<string, unknown>) {
  const data = await dataset(),
    started = performance.now();
  const result = await execute(model, data, config);
  const inputs =
    model === "logistic_regression"
      ? { loans: data.loans, excluded: data.excluded }
      : ["ridge", "naive"].includes(model)
        ? data.companies.find((c) => c.ticker === config.symbol)?.prices
        : { assumptions: config };
  const hash = await sha(inputs),
    source = process.env.NEXT_PUBLIC_CODE_VERSION || "local-static-build";
  const run: Run = {
    id: id("RUN"),
    model,
    created_at: new Date().toISOString(),
    status: "completed",
    config: structuredClone(config),
    snapshot_hash: hash,
    source_hash: source,
    code_version: source,
    dataset_id: data.version,
    duration_seconds: Math.round((performance.now() - started) * 1000) / 1e6,
    ...result,
  };
  const snapshot = await read("snapshots", hash);
  await write([
    ...(snapshot
      ? []
      : [{ store: "snapshots", value: { id: hash, payload: inputs } }]),
    { store: "runs", value: run },
  ]);
  return run;
}
export async function browserApi<T>(path: string, body?: unknown): Promise<T> {
  const u = new URL(path, "https://workbench.invalid"),
    parts = u.pathname.split("/").filter(Boolean),
    config = (body || {}) as Record<string, unknown>;
  if (u.searchParams.get("mode") === "live")
    throw new Error(
      "GitHub Pages uses public synthetic data. Live data access requires the local FastAPI version; credentials are never stored on this site.",
    );
  let result: unknown;
  if (parts[0] === "health")
    result = { status: "ok", mode: "browser-demo", as_of: "2025-12-31" };
  else if (parts[0] === "companies") {
    const data = await dataset();
    if (parts[1] === "search") {
      const q = (u.searchParams.get("q") || "").toLowerCase();
      result = data.companies
        .filter((c) => (c.name + c.ticker).toLowerCase().includes(q))
        .map((c) => ({
          name: c.name,
          ticker: c.ticker,
          cik: c.cik,
        })) as CompanyOption[];
    } else {
      const c = data.companies.find(
        (c) => c.cik === parts[1] || c.ticker === parts[1].toUpperCase(),
      );
      if (!c) throw new Error("Unknown demonstration company.");
      const asOf = u.searchParams.get("as_of") || "2025-12-31",
        period = u.searchParams.get("period") || "annual";
      const company: Company = {
        ...c,
        as_of: asOf,
        period,
        facts:
          period === "annual" ? c.facts.filter((f) => f.filed <= asOf) : [],
        prices: c.prices?.filter((p) => p.date <= asOf),
      };
      result = parts[2] === "facts" ? company.facts : company;
    }
  } else if (parts[0] === "forecast" && body)
    result = await runModel(String(config.model), config);
  else if (parts[0] === "simulation" && body)
    result = await runModel("gbm", config);
  else if (parts[0] === "credit" && parts[1] === "train" && body)
    result = await runModel("logistic_regression", config);
  else if (parts[0] === "credit" && parts[1] === "stress" && body)
    result = await runModel("expected_loss", config);
  else if (parts[0] === "runs") {
    if (parts[1]) {
      const r = await savedRun(parts[1]);
      result =
        parts[2] === "snapshot"
          ? (await read<{ payload: unknown }>("snapshots", r.snapshot_hash))
              .payload
          : r;
    } else
      result = (await read<Run[]>("runs")).sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      );
  } else if (parts[0] === "reports") {
    if (body) {
      const r = await savedRun(String(config.run_id));
      const report: Report = {
        id: id("RPT"),
        run_id: r.id,
        created_at: new Date().toISOString(),
      };
      await write([{ store: "reports", value: report }]);
      result = {
        ...report,
        pdf_url: `/reports/${report.id}/pdf`,
        html_url: `/reports/${report.id}/html`,
      };
    } else
      result = (await read<Report[]>("reports")).sort((a, b) =>
        (b.created_at || "").localeCompare(a.created_at || ""),
      );
  } else
    throw new Error(
      "This endpoint is available in the local/server edition only.",
    );
  return result as T;
}
const escape = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
async function reportBlob(run: Run, format: string) {
  const facts = [
    ["Research question", run.target],
    ["Research date", run.created_at],
    ["Author", "Aditya Kanth Manne"],
    ["Dataset", run.dataset_id],
    ["Training", run.training_period?.join(" to ") || "Not applicable"],
    ["Evaluation", run.holdout_period?.join(" to ") || "Not applicable"],
    ["Snapshot SHA-256", run.snapshot_hash],
    ["Build version", run.code_version],
    ["Configuration", JSON.stringify(run.config)],
    ["Limitations", run.limitations.join(" ")],
    ["Storage", "Saved in this browser only; data and runs are not uploaded."],
    [
      "Independent status",
      "Independent portfolio research prototype. No affiliation with or endorsement by KBRA is implied.",
    ],
  ];
  if (format === "html")
    return new Blob(
      [
        `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(run.id)} Research Note</title><style>body{font:16px/1.7 system-ui;max-width:800px;margin:50px auto;padding:20px;color:#20332f}td{padding:9px;border-bottom:1px solid #ddd}p{overflow-wrap:anywhere}h1{font-size:36px}@media print{body{margin:0}}</style><h1>Credit Research Workbench</h1><p>Quantitative research with transparent assumptions.</p><strong>SYNTHETIC DEMONSTRATION / ILLUSTRATIVE ASSUMPTIONS</strong><h2>${escape(run.id)}</h2><h2>Stored results</h2><table>${Object.entries(
          run.metrics,
        )
          .map(
            ([k, v]) =>
              `<tr><td>${escape(k.replaceAll("_", " "))}</td><td>${escape(v.toLocaleString("en-US", { maximumFractionDigits: 6 }))}</td></tr>`,
          )
          .join(
            "",
          )}</table>${facts.map(([k, v]) => `<h2>${escape(k)}</h2><p>${escape(v)}</p>`).join("")}<h2>Scenario inputs</h2><pre>${escape(JSON.stringify(run.scenarios || [], null, 2))}</pre></html>`,
      ],
      { type: "text/html" },
    );
  const { jsPDF } = await import("jspdf"),
    pdf = new jsPDF({ unit: "pt", format: "letter" });
  let y = 50;
  const bottom = 730;
  const text = (value: string, size = 10, color = "#20332f") => {
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    const lines = pdf.splitTextToSize(value, 510) as string[];
    for (const line of lines) {
      if (y > bottom) {
        pdf.addPage();
        y = 50;
      }
      pdf.text(line, 50, y);
      y += size * 1.5;
    }
    y += 8;
  };
  text("CREDIT RESEARCH WORKBENCH / RESEARCH NOTE", 10, "#2a7367");
  text("Quantitative research with transparent assumptions.", 24);
  text("SYNTHETIC DEMONSTRATION / ILLUSTRATIVE ASSUMPTIONS", 9);
  text(run.id, 15);
  text("Stored results", 16);
  for (const [k, v] of Object.entries(run.metrics))
    text(
      `${k.replaceAll("_", " ")}: ${v.toLocaleString("en-US", { maximumFractionDigits: 6 })}`,
    );
  if (run.scenarios) {
    text("Stress assumptions / 12 months", 16);
    for (const s of run.scenarios)
      text(
        `${s.name}: PD ${(s.pd * 100).toFixed(1)}%, LGD ${(s.lgd * 100).toFixed(1)}%, EAD $${s.ead.toLocaleString()}; expected loss $${s.expected_loss?.toLocaleString()}.`,
      );
  }
  for (const [k, v] of facts) {
    // Keep section labels with the start of their content on printed pages.
    if (y > bottom - 55) {
      pdf.addPage();
      y = 50;
    }
    text(k, 14);
    text(v);
  }
  for (let page = 1; page <= pdf.getNumberOfPages(); page++) {
    pdf.setPage(page);
    pdf.setFontSize(8);
    pdf.setTextColor("#78817d");
    pdf.text(`Independent research / Browser demo / Page ${page}`, 50, 765);
  }
  pdf.setProperties({
    title: `Research Note ${run.id}`,
    author: "Aditya Kanth Manne",
  });
  return pdf.output("blob");
}
export async function downloadResource(path: string) {
  const parts = path
    .replace(/^\/api/, "")
    .split("/")
    .filter(Boolean);
  let blob: Blob, name: string;
  if (parts[0] === "reports") {
    const report = await read<Report | undefined>("reports", parts[1]);
    if (!report) throw new Error("Report not found in this browser.");
    blob = await reportBlob(await savedRun(report.run_id), parts[2]);
    name = `${report.id}.${parts[2]}`;
  } else {
    const value = await browserApi(path.replace(/^\/api/, ""));
    blob = new Blob([JSON.stringify(value, null, 2)], {
      type: "application/json",
    });
    name = `${parts[1]}${parts[2] === "snapshot" ? "-snapshot" : ""}.json`;
  }
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
