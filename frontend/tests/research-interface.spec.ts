import { test, expect } from "@playwright/test";

test("analyst workflow supports keyboard navigation and mobile widths", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  const brief = page.getByRole("tab", { name: "Research brief" });
  await expect(brief).toHaveAttribute("aria-selected", "true");
  await brief.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("tab", { name: "Study design" })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(page.getByRole("tab", { name: "Model review" })).toHaveAttribute("aria-selected", "true");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("direct links reveal additional research tools", async ({ page }) => {
  await page.goto("./#scenarios");
  await expect(page.locator("#additional-tools")).toHaveAttribute("open", "");
  await expect(page.locator("#scenarios")).toBeVisible();
});
