import { test, expect } from "@playwright/test";

test("workspace navigation, search, dialogs and appearance", async ({
  page,
}) => {
  await page.goto("./");
  const nav = page.getByRole("navigation", { name: "Research navigation" });
  for (const name of [
    "Mortgage case study",
    "Data explorer",
    "Model lab",
    "Credit risk",
    "Economic scenarios",
    "Monte Carlo",
    "Cash waterfall",
    "Model validation",
    "Research tools",
    "Research report",
    "Activity history",
    "Model cards",
    "Overview",
  ]) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await expect(search).toBeVisible();
  await search
    .getByPlaceholder("Find a tool or workspace…")
    .fill("Monte Carlo");
  await search.getByRole("link", { name: "Monte Carlo" }).click();
  await expect(search).not.toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Monte Carlo" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "About this project" }).click();
  await expect(
    page.getByRole("dialog", { name: "About this project" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "About this project" }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.getByRole("button", { name: "Light mode" })).toBeVisible();
});

test("mobile navigation opens and closes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Data explorer" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Data explorer" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Research navigation" }),
  ).not.toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
