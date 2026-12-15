import { test, expect, Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Run } from "../lib/api";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";
const route = (value = "") => `${prefix}/${value}`;
async function runs(page: Page): Promise<Run[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const r = indexedDB.open("credit-workbench-pages-v1", 1);
        r.onsuccess = () => {
          const db = r.result;
          const query = db.transaction("runs").objectStore("runs").getAll();
          query.onsuccess = () => {
            db.close();
            resolve(query.result);
          };
          query.onerror = reject;
        };
        r.onerror = reject;
      }),
  );
}
async function latest(page: Page) {
  return (await runs(page)).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  )[0];
}

test("every exported route loads directly and reloads at the project prefix without APIs", async ({
  page,
  baseURL,
}) => {
  const badRequests: string[] = [],
    errors: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().includes("/api/") ||
      new URL(r.url()).origin !== new URL(baseURL!).origin
    )
      badRequests.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  for (const path of [
    "",
    "companies/",
    "companies/DEMO/",
    "companies/HARB/",
    "companies/CEDR/",
    "forecast/",
    "credit/",
    "runs/",
    "reports/",
    "pitch/",
  ]) {
    const response = await page.goto(route(path));
    expect(response?.status()).toBe(200);
    await expect(
      page.getByText("Shareable browser demo", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".error[role=alert]")).toHaveCount(0);
  }
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "KBRA Mission and Values" }),
  ).toBeVisible();
  expect(badRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test("browser forecasts and credit fit match independent Python reference results", async ({
  page,
}) => {
  const fixture = await (
    await page.request.get(route("demo/dataset.json"))
  ).json();
  await page.goto(route("forecast/"));
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(page.getByText("Implied point forecast")).toBeVisible();
  const forecast = await latest(page);
  for (const key of [
    "mae_usd",
    "rmse_usd",
    "baseline_mae_usd",
    "directional_accuracy",
  ])
    expect(forecast.metrics[key]).toBeCloseTo(
      fixture.forecast_reference.metrics[key],
      7,
    );
  await page.getByLabel(/^Model/).selectOption("naive");
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(page.getByText(/Configuration changed/)).toHaveCount(0);
  const naive = await latest(page);
  expect(naive.metrics.mae_usd).toBe(naive.metrics.baseline_mae_usd);
  await page.getByRole("link", { name: "Credit Lab", exact: true }).click();
  await page.getByRole("button", { name: "Train credit model" }).click();
  await expect(
    page.getByRole("heading", { name: "Calibration · predicted vs observed" }),
  ).toBeVisible();
  const credit = await latest(page);
  for (const key of [
    "roc_auc",
    "brier_score",
    "mean_event_probability",
    "observed_event_rate",
    "training_loans",
    "evaluation_loans",
  ])
    expect(credit.metrics[key]).toBeCloseTo(
      fixture.credit_reference.metrics[key],
      3,
    );
  expect(credit.training_period![1] < credit.holdout_period![0]).toBeTruthy();
  await page.getByLabel("Logistic regularization C").fill("0.01");
  await page.getByRole("button", { name: "Train credit model" }).click();
  await expect(page.getByText(/Parameters changed/)).toHaveCount(0);
  const changed = await latest(page);
  expect(changed.id).not.toBe(credit.id);
  expect(changed.coefficients!.ltv).not.toBeCloseTo(
    credit.coefficients!.ltv,
    3,
  );
  await page.reload();
  expect((await runs(page)).length).toBe(4);
});

test("static scenarios persist, compare, duplicate and produce real PDF, HTML and snapshot downloads", async ({
  page,
}) => {
  await page.goto(route("credit/"));
  await page.getByRole("slider").first().fill("0.08");
  await expect(
    page.getByText("$32,000", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save scenario run" }).click();
  await expect(
    page.getByRole("dialog", { name: "Saved research run" }),
  ).toBeVisible();
  const saved = await latest(page);
  expect(saved.metrics["Base expected loss USD"]).toBe(32000);
  const snapshotDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "Input snapshot" }).click();
  const snapshot = await snapshotDownload;
  expect(
    JSON.parse(await readFile((await snapshot.path())!, "utf8")).assumptions
      .scenarios[0].pd,
  ).toBe(0.08);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Generate report" })
    .click();
  await expect(page.getByText(/Report created from/)).toBeVisible();
  const pdfPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "PDF", exact: true }).first().click();
  const pdf = await pdfPromise;
  await pdf.saveAs(test.info().outputPath("browser-report.pdf"));
  const bytes = await readFile((await pdf.path())!);
  expect(bytes.subarray(0, 4).toString()).toBe("%PDF");
  expect(bytes.toString("latin1")).toContain(saved.id);
  expect(bytes.toString("latin1")).toContain("32,000");
  const htmlPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "HTML", exact: true }).first().click();
  const html = await htmlPromise;
  const text = await readFile((await html.path())!, "utf8");
  expect(text).toContain(saved.id);
  expect(text).toContain("32,000");
  expect(text).toContain(saved.snapshot_hash);
  await page
    .getByRole("link", { name: "Research Runs", exact: false })
    .first()
    .click();
  await page
    .getByRole("button", { name: saved.id, exact: false })
    .first()
    .click();
  await page.getByRole("button", { name: "Duplicate configuration" }).click();
  await page.getByRole("button", { name: "Save scenario run" }).click();
  await page.getByRole("button", { name: "Close run" }).click();
  await page
    .getByRole("link", { name: "Research Runs", exact: false })
    .first()
    .click();
  await page.getByRole("checkbox").nth(0).check();
  await page.getByRole("checkbox").nth(1).check();
  await expect(
    page.getByRole("heading", { name: "Side-by-side comparison" }),
  ).toBeVisible();
  await page.reload();
  expect(await runs(page)).toHaveLength(2);
});

test("seeded simulation has the analytical zero-volatility limit and responsive pages work", async ({
  page,
}) => {
  await page.goto(route("forecast/"));
  await page.getByRole("button", { name: "Monte Carlo simulation" }).click();
  await page.getByLabel("Annual volatility").fill("0");
  await page.getByLabel("Horizon · trading days").fill("252");
  await page.getByLabel("Simulation paths").fill("100");
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Simulated price percentiles · USD" }),
  ).toBeVisible();
  const a = await latest(page);
  expect(a.metrics.terminal_median).toBeCloseTo(100 * Math.exp(0.06), 7);
  expect(a.metrics.terminal_p05).toBe(a.metrics.terminal_p95);
  await page.getByLabel("Annual volatility").fill(".22");
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(page.getByText(/Configuration changed/)).toHaveCount(0);
  const b = await latest(page);
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect.poll(async () => (await runs(page)).length).toBe(3);
  const c = await latest(page);
  expect(c.bands).toEqual(b.bands);
  expect(c.metrics.probability_below_initial).toBeGreaterThanOrEqual(0);
  expect(c.metrics.probability_below_initial).toBeLessThanOrEqual(1);
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 1180 });
    await page.goto(route());
    await expect(
      page.getByRole("heading", { name: "Quantitative Research Overview" }),
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      )
      .toBeTruthy();
  }
});
