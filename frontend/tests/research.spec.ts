import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
const facts = [
  {
    metric: "revenue",
    concept: "Revenues",
    taxonomy: "us-gaap",
    value: 100000000,
    unit: "USD",
    start: "2024-01-01",
    end: "2024-12-31",
    filed: "2025-02-01",
    form: "10-K",
    accession: "test",
    source_url: "https://www.sec.gov/",
    retrieved_at: "2025-02-01",
    source: "SEC EDGAR",
  },
];
test("research dashboard, statements, model sliders and editable report", async ({
  page,
}) => {
  const prices = Array.from({ length: 300 }, (_, i) => ({
    date: new Date(Date.UTC(2023, 0, i + 1)).toISOString().slice(0, 10),
    close: 100 + i * 0.1 + Math.sin(i / 8),
  }));
  await page.route("**/api/research/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith("/search")
      ? [{ ticker: "TEST", name: "Test Company", cik: "123" }]
      : path.includes("/company/")
        ? {
            name: "Test Company",
            cik: "123",
            annual: facts,
            quarterly: [],
            source: "SEC EDGAR",
            as_of: "2025-01-01",
          }
        : path.includes("/prices/")
          ? prices
          : [];
    await route.fulfill({ json: data });
  });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Data explorer" })
    .click();
  await page.getByPlaceholder("Name, ticker or CUSIP").fill("TEST");
  await page.getByRole("button", { name: "Search securities" }).click();
  await page.getByRole("button", { name: /TEST · Test Company/ }).click();
  await expect(
    page.getByRole("heading", { name: "Financial statements" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "quarterly", exact: true }).click();
  await page.getByRole("button", { name: "annual", exact: true }).click();
  await page.getByRole("button", { name: "100 +" }).click();
  await page.getByRole("button", { name: "Load market prices" }).click();
  await page.getByRole("link", { name: "Compare models" }).click();
  await expect(
    page.getByRole("heading", { name: /Strategy comparison/ }),
  ).toBeVisible();
  await expect(page.getByText("Alpha / yr")).toBeVisible();
  await page.getByRole("slider").first().fill("100");
  await page.getByRole("button", { name: "Add note" }).first().click();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Research report" })
    .click();
  await expect(page.getByLabel("Note title").last()).toHaveValue(
    "Buy and hold analysis",
  );
  await page
    .locator("#notes")
    .getByRole("button", { name: "Add note" })
    .click();
  await page.getByLabel("Note content").last().fill("Additional research");
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download entire page" })
    .first()
    .click();
  const file = await download;
  expect(file.suggestedFilename()).toContain(".html");
  const html = await readFile((await file.path())!, "utf8");
  expect(html).toContain("Additional research");
  expect(html).toContain("Expected loss by scenario");
  expect(html).toContain("Alpha / yr");
  expect(html).toContain("data:image/");
  await page.reload();
  await expect(page.getByLabel("Note content").last()).toHaveValue(
    "Additional research",
  );
});

test("fixed-income search opens source details and adds a report note", async ({
  page,
}) => {
  await page.route("**/api/research/fixed-income?**", async (route) => {
    await route.fulfill({
      json: [
        {
          ticker: "912797VA2",
          name: "US Treasury Bill",
          cik: "",
          type: "Treasury",
          source: "US Treasury Fiscal Data",
          source_url: "https://fiscaldata.treasury.gov/",
          details: { maturity_date: "2027-01-01" },
        },
      ],
    });
  });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Data explorer" })
    .click();
  await page.getByLabel("Asset class").selectOption("treasury");
  await page.getByPlaceholder("Name, ticker or CUSIP").fill("912797VA2");
  await page.getByRole("button", { name: "Search securities" }).click();
  await page
    .getByRole("button", { name: /912797VA2 · US Treasury Bill/ })
    .click();
  await expect(page.getByText("maturity date · 2027-01-01")).toBeVisible();
  await page.getByRole("button", { name: "Add security to notes" }).click();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Research report" })
    .click();
  await expect(page.getByLabel("Note title").last()).toHaveValue(
    "US Treasury Bill",
  );
});

test("quant engine shows responsive model visuals", async ({ page }) => {
  await page.goto("/#research-tools");
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Research tools" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Expected loss by scenario" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Cash allocation" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Monte Carlo" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Monte Carlo Simulation Studio" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Research tools" })
    .click();
  const pd = page.getByRole("slider", { name: /Probability of default/ });
  await pd.fill("0.2");
  await expect(page.getByText("20.00%", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Add to notes" }).first().click();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Research report" })
    .click();
  await expect(page.getByLabel("Note title").last()).toHaveValue(
    /credit stress/,
  );
});
