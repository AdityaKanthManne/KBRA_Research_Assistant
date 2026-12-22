import { test, expect } from "@playwright/test";

test("research navigation, search, settings and project information", async ({
  page,
}) => {
  await page.goto("./");
  const nav = page.getByRole("navigation", { name: "Research navigation" });
  await expect(
    page.getByRole("heading", { name: "Mortgage credit research" }),
  ).toBeVisible();
  for (const name of [
    "Research",
    "Data",
    "Modeling",
    "Simulation",
    "Structured finance",
    "Validation",
    "Experiments",
    "Reports",
    "Reviewer",
    "Overview",
  ]) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await search.getByPlaceholder("Search research modules…").fill("simulation");
  await search.getByRole("link", { name: /Simulation/ }).click();
  await expect(
    page.getByRole("heading", { name: "Simulation", exact: true }),
  ).toBeVisible();
  await nav.getByRole("link", { name: "About this project" }).click();
  await expect(
    page.getByRole("dialog", { name: "About this project" }),
  ).toContainText("Aditya Kanth Manne");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "About this project" }),
  ).not.toBeVisible();
  await page.getByLabel("Workspace settings").click();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("mobile drawer and direct project link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./#about-project");
  await expect(
    page.getByRole("dialog", { name: "About this project" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close about" }).click();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("navigation", { name: "Research navigation" })
    .getByRole("link", { name: "Data", exact: true })
    .click();
  await expect(
    page.getByRole("navigation", { name: "Research navigation" }),
  ).not.toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
