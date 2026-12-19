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
