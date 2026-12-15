import { test, expect } from "@playwright/test";

test("research loop: source, forecast, credit, stress, reports and comparison", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Quantitative Research Overview" }),
  ).toBeVisible();
  await expect(page.locator(".recharts-xAxis").first()).toBeVisible();
  await page.getByRole("link", { name: "Companies", exact: true }).click();
  await page.getByRole("button", { name: "820", exact: false }).first().click();
  await expect(
    page.getByRole("dialog", { name: "Source inspector" }),
  ).toBeVisible();
  await expect(page.getByText("synthetic / revenue")).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.locator(".ratio-item").first().click();
  await expect(page.getByText("Numerator · net income")).toBeVisible();
  await expect(page.getByText("Denominator · revenue")).toBeVisible();
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.getByRole("link", { name: "Forecast Lab", exact: true }).click();
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(page.getByText("Implied point forecast")).toBeVisible();
  await page.getByLabel("Forecast horizon").fill("10");
  await expect(page.getByText(/Configuration changed/)).toBeVisible();
  await page.getByRole("link", { name: "Credit Lab", exact: true }).click();
  await page.getByRole("button", { name: "Train credit model" }).click();
  await expect(
    page.getByRole("heading", { name: "Calibration · predicted vs observed" }),
  ).toBeVisible();
  const sliders = page.getByRole("slider");
  await sliders.first().fill("0.08");
  await expect(
    page.getByText("$32,000", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save scenario run" }).click();
  await expect(
    page.getByRole("dialog", { name: "Saved research run" }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Generate report" })
    .click();
  await expect(page.getByText(/Report created from/)).toBeVisible();
  const pdf = page.getByRole("link", { name: "PDF", exact: true }).first();
  const response = await page.request.get((await pdf.getAttribute("href"))!);
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");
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
  await expect(page.getByRole("table")).toBeVisible();
});

test("tablet layout and theme", async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Quantitative Research Overview" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Toggle dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.goto("/pitch");
  await expect(
    page.getByRole("heading", { name: "KBRA Mission and Values" }),
  ).toBeVisible();
});

test("simulation, tooltip, sensitivity and keyboard source inspector", async ({
  page,
}) => {
  await page.goto("/forecast");
  await page.getByRole("button", { name: "Monte Carlo simulation" }).click();
  await page.getByLabel("Simulation paths").fill("100");
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Simulated price percentiles · USD" }),
  ).toBeVisible();
  await expect(page.locator(".recharts-xAxis").first()).toBeVisible();
  await page
    .locator(".recharts-surface")
    .first()
    .hover({ position: { x: 180, y: 100 } });
  await expect(page.locator(".recharts-tooltip-wrapper").first()).toBeVisible();
  await page.getByRole("link", { name: "Credit Lab", exact: true }).click();
  await page
    .getByRole("button", {
      name: "PD 4.0%, LGD 40.0%, expected loss $16,000",
      exact: true,
    })
    .click();
  await expect(page.getByText("= $16,000", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Companies", exact: true }).click();
  await page.getByRole("button", { name: "820", exact: false }).first().click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/companies/HARB");
  await expect(
    page.getByRole("heading", { name: "Harbor Technologies" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
