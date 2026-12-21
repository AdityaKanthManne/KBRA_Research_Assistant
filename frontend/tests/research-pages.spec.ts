import { test, expect } from "@playwright/test";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";
test("static research workspace routes and local report persistence", async ({
  page,
}) => {
  for (const route of ["", "models/", "report-builder/"]) {
    expect((await page.goto(prefix + "/" + route))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const logo = page.getByRole("img", { name: "KBRA" });
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(page.getByLabel("About this project")).toContainText(
      "Aditya Kanth Manne",
    );
    await expect(page.getByLabel("About this project")).toContainText(
      "KBRA 2027 Summer Intern",
    );
  }
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByLabel("Note content").last().fill("Research evidence");
  await page.reload();
  await expect(page.getByLabel("Note content").last()).toHaveValue(
    "Research evidence",
  );
});

test("published search and price snapshots work without a backend", async ({
  page,
}) => {
  await page.goto(prefix + "/");
  await page.getByPlaceholder("Name, ticker or CUSIP").fill("AAPL");
  await page.getByRole("button", { name: "Search securities" }).click();
  await page
    .getByRole("button", { name: /AAPL · Apple Inc/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Load market prices" }).click();
  await expect(page.getByText(/Price history through/)).toBeVisible();
  await page.getByRole("link", { name: "Compare models" }).click();
  await expect(page.getByText("Alpha / yr")).toBeVisible();
});

test("economic charts load without a FRED key", async ({ page }) => {
  await page.goto(prefix + "/");
  await expect(page.getByRole("img", { name: /value by date/ })).toBeVisible();
  await page.getByLabel("Economic series").selectOption("UNRATE");
  await expect(
    page.getByRole("link", { name: /FRED \/ ALFRED/ }),
  ).toHaveAttribute("href", "https://fred.stlouisfed.org/series/UNRATE");
  await page.getByLabel("Economic chart range").selectOption("10");
  await expect(page.getByRole("img", { name: /value by date/ })).toBeVisible();
});

test("Monte Carlo worker, playback, inspection and reproducibility", async ({
  page,
}) => {
  await page.goto(prefix + "/");
  const studio = page.getByRole("region", {
    name: "Monte Carlo Simulation Studio",
  });
  await studio.getByLabel("Simulation paths").selectOption("100");
  await studio.getByLabel("Forecast horizon").selectOption("21");
  await studio
    .locator(".studio-field")
    .filter({ hasText: "Annual expected return" })
    .locator('input[type="number"]')
    .fill("0");
  await studio
    .locator(".studio-field")
    .filter({ hasText: "Annual volatility" })
    .locator('input[type="number"]')
    .fill("0");
  await studio.getByRole("button", { name: "Run simulation" }).click();
  await expect(studio.getByText(/100 paths computed/)).toBeVisible();
  await studio.getByRole("button", { name: "Pause" }).click();
  await studio.getByLabel(/Timeline · Day/).fill("21");
  await studio.getByRole("button", { name: "Individual paths" }).click();
  await expect(
    studio.getByRole("img", { name: "Individual paths simulation chart" }),
  ).toBeVisible();
  await studio.getByLabel("Path #").fill("2");
  await expect(studio.getByText("Selected path #2")).toBeVisible();
  for (const label of [
    "Density heatmap",
    "Price histogram",
    "Cumulative probability",
    "Drawdown distribution",
    "Convergence",
    "Fan chart",
  ]) {
    await studio.getByRole("button", { name: label, exact: true }).click();
    await expect(
      studio.getByRole("img", { name: label + " simulation chart" }),
    ).toBeVisible();
  }
  const download = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Path CSV + shocks" }).click();
  expect((await download).suggestedFilename()).toBe("gbm-path-2.csv");
  await studio.getByRole("button", { name: "Replay same seed" }).click();
  await expect(studio.getByText(/100 paths computed/)).toBeVisible();
  await expect(studio.getByText(/Experiment history · 2 runs/)).toBeVisible();
});

test("credit fitting and connected economic waterfall", async ({ page }) => {
  await page.goto(prefix + "/");
  const credit = page.getByRole("region", { name: "Credit risk studio" });
  await credit.getByRole("button", { name: "Fit credit model" }).click();
  await expect(credit.getByText(/Trained on .* synthetic loans/)).toBeVisible();
  await credit.getByLabel(/Review threshold/).fill("0.25");
  await expect(credit.getByText("Review workload")).toBeVisible();
  const economic = page.getByRole("region", {
    name: "Economic scenario studio",
  });
  await economic.getByLabel("Scenario preset").selectOption("Recession-style");
  await economic.getByRole("button", { name: "Simulate portfolio" }).click();
  await expect(economic.getByText("99th percentile")).toBeVisible();
  await economic
    .getByRole("button", { name: "Apply selected loss scenario to waterfall" })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Structured finance waterfall studio" })
      .getByRole("heading", { name: "Month 1 allocation" }),
  ).toBeVisible();
  await economic.getByRole("button", { name: "Apply PD to waterfall" }).click();
  const waterfall = page.getByRole("region", {
    name: "Structured finance waterfall studio",
  });
  await expect(
    economic.getByText("Applied to waterfall annual default rate."),
  ).toBeVisible();
  await waterfall
    .getByRole("button", { name: "Play monthly cash flows" })
    .click();
  await expect(
    waterfall.getByRole("heading", { name: /Month [2-9] allocation/ }),
  ).toBeVisible();
  await waterfall.getByRole("button", { name: "Pause" }).click();
});

test("regression sandbox, alpha comparison, model arena and preferences", async ({
  page,
}) => {
  await page.goto(prefix + "/");
  const regression = page.getByRole("region", {
    name: "Linear regression laboratory",
  });
  await regression.getByRole("button", { name: "Add outlier" }).click();
  await regression.getByRole("button", { name: "Remove selected" }).click();
  await regression.getByLabel("Quadratic feature").check();
  await regression.getByLabel("OLS confidence band").check();
  await expect(regression.getByText(/Coefficients ·/)).toBeVisible();
  await page.getByPlaceholder("Name, ticker or CUSIP").fill("AAPL");
  await page.getByRole("button", { name: "Search securities" }).click();
  await page
    .getByRole("button", { name: /AAPL · Apple Inc/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Load market prices" }).click();
  const alpha = page.getByRole("region", { name: "Alpha builder" });
  await alpha.getByRole("button", { name: "Save comparison" }).click();
  await expect(
    alpha.getByRole("columnheader", { name: "Saved" }),
  ).toBeVisible();
  const arena = page.getByRole("region", { name: "Model comparison arena" });
  await arena.getByRole("button", { name: "Compare models" }).click();
  await expect(arena.getByRole("cell", { name: "Lasso" })).toBeVisible();
  await page.getByLabel("Workspace mode").selectOption("Researcher");
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.reload();
  await expect(page.getByLabel("Workspace mode")).toHaveValue("Researcher");
  await expect(page.getByRole("button", { name: "Light mode" })).toBeVisible();
  await expect(page.getByText(/Compared OLS, ridge and lasso/)).toBeVisible();
});
