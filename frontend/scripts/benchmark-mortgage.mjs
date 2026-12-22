import { chromium } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
const frontend = resolve(fileURLToPath(new URL("..", import.meta.url)));
const root = resolve(frontend, "..");
const server = spawn(process.execPath, ["scripts/serve-pages.mjs"], {
  cwd: frontend,
  stdio: "ignore",
});
const url = "http://127.0.0.1:4173/KBRA_Research_Assistant/";
let browser;
try {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({ args: ["--enable-precise-memory-info"] });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  const now = () => performance.now();
  const metrics = {
    date: new Date().toISOString(),
    platform: os.platform(),
    arch: os.arch(),
    node: process.version,
    browser: browser.version(),
    viewport: "1440x1000",
    conditions:
      "Static local preview, Chromium headless, single browser tab. End-to-end times include UI and simulation debounce.",
  };
  let start = now();
  await page.goto(url, { waitUntil: "networkidle" });
  metrics.initialLoadMs = Math.round(now() - start);
  const lab = page.getByRole("region", {
    name: "Mortgage research laboratory",
  });
  const tab = async (name) =>
    page.locator("#workflow-" + name.replaceAll(" ", "-")).click();
  const shot = async (name) => {
    await lab.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await page.screenshot({
      path: resolve(root, "docs/screenshots", "mortgage-" + name + ".png"),
    });
  };
  await mkdir(resolve(root, "docs/screenshots"), { recursive: true });
  start = now();
  await lab.getByRole("button", { name: "Launch mortgage research" }).click();
  await tab("Modeling");
  await lab.getByText("Credit model comparison").waitFor({ timeout: 120000 });
  metrics.fitAndRenderMs = Math.round(now() - start);
  await tab("Overview");
  await lab.getByText("Stress expected loss").waitFor({ timeout: 120000 });
  metrics.fitAndInitialSimulationMs = Math.round(now() - start);
  await shot("overview");
  for (const name of [
    "Data",
    "Modeling",
    "Simulation",
    "Structured finance",
    "Validation",
    "Experiments",
    "Reports",
  ]) {
    await tab(name);
    if (name === "Structured finance")
      (await lab
        .getByRole("button", { name: "Project monthly cash flows" })
        .click(),
        await lab.getByText(/Payment priorities/).waitFor({ timeout: 120000 }));
    if (name === "Validation")
      (await lab
        .getByRole("button", { name: "Run independent checks" })
        .click(),
        await lab
          .getByText(/014 · Pass · Python\/browser parity/)
          .waitFor({ timeout: 120000 }));
    await shot(name.toLowerCase().replaceAll(" ", "-"));
    if (name === "Validation") {
      await lab
        .getByRole("button", { name: "Reproduce original baseline" })
        .click();
      await lab
        .getByText(/Original implementation evaluated at threshold/)
        .waitFor({ timeout: 120000 });
      metrics.originalBaseline = await lab
        .getByRole("heading", {
          name: "Why High Classification Accuracy Can Conceal Credit Risk",
        })
        .locator("..")
        .innerText();
    }
  }
  // Preserve a real, reviewed-by-the-script example of the active synthetic run.
  await lab
    .getByRole("button", { name: "Save experiment", exact: true })
    .click();
  const examplePdf = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Download research PDF" }).click();
  await (
    await examplePdf
  ).saveAs(resolve(root, "research/reports/mortgage-research-example.pdf"));
  await tab("Experiments");
  const exampleJson = page.waitForEvent("download");
  await lab.getByRole("button", { name: "Export JSON" }).first().click();
  await (
    await exampleJson
  ).saveAs(resolve(root, "research/experiments/exp-005-severe-example.json"));
  await tab("Simulation");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  const memory = async () => {
    const m = await cdp.send("Performance.getMetrics");
    return (
      Math.round(
        (m.metrics.find((x) => x.name === "JSHeapUsedSize").value / 1048576) *
          100,
      ) / 100
    );
  };
  metrics.simulations = {};
  for (const paths of [10000, 50000, 100000]) {
    start = now();
    await page.evaluate(() => {
      window.__frames = 0;
      window.__measure = true;
      const tick = () => {
        if (window.__measure) {
          window.__frames++;
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
    if (paths === 10000) {
      await lab.getByRole("button", { name: "Replay same seed" }).click();
      await lab
        .getByText(/10,000 draws per scenario/)
        .waitFor({ state: "hidden" });
    } else await lab.getByLabel("Draws").selectOption(String(paths));
    await lab
      .getByText(
        new RegExp(paths.toLocaleString("en-US") + " draws per scenario"),
      )
      .waitFor({ timeout: 180000 });
    const elapsed = now() - start;
    const frames = await page.evaluate(() => {
      window.__measure = false;
      return window.__frames;
    });
    metrics.simulations[paths] = {
      elapsedMs: Math.round(elapsed),
      animationFrames: frames,
      mainHeapMiB: await memory(),
    };
  }
  start = now();
  const unemployment = lab.getByLabel(/Unemployment %/);
  await unemployment.focus();
  await unemployment.press("ArrowRight");
  await lab
    .getByText(/100,000 draws per scenario/)
    .waitFor({ state: "hidden" });
  await lab
    .getByText(/100,000 draws per scenario/)
    .waitFor({ timeout: 180000 });
  metrics.scenarioRecalculationMs = Math.round(now() - start);
  await tab("Reports");
  start = now();
  const downloadPromise = page.waitForEvent("download", { timeout: 120000 });
  await lab.getByRole("button", { name: "Download research PDF" }).click();
  const pdf = await downloadPromise;
  await pdf.path();
  metrics.pdfDownloadMs = Math.round(now() - start);
  metrics.mainHeapMiB = await memory();
  await writeFile(
    resolve(root, "research/reports/browser-benchmark.json"),
    JSON.stringify(metrics, null, 2) + "\n",
  );
  console.log(JSON.stringify(metrics, null, 2));
} finally {
  if (browser) await browser.close();
  server.kill();
}
