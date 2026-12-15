import { test, expect } from "@playwright/test";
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
  await page.getByPlaceholder("Company name or ticker").fill("TEST");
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
  await page.getByRole("link", { name: "Report builder" }).click();
  await expect(page.getByLabel("Note title").last()).toHaveValue("Buy and hold analysis");
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByLabel("Note content").last().fill("Additional research");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Markdown" }).click();
  expect((await download).suggestedFilename()).toContain(".md");
  await page.reload();
  await expect(page.getByLabel("Note content").last()).toHaveValue(
    "Additional research",
  );
});
