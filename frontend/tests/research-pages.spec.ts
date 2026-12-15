import { test, expect } from "@playwright/test";
const prefix = process.env.NEXT_PUBLIC_BASE_PATH ?? "/KBRA_Research_Assistant";
test("static research workspace routes and local report persistence", async ({
  page,
}) => {
  for (const route of ["", "models/", "report-builder/"]) {
    expect((await page.goto(prefix + "/" + route))?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  }
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByLabel("Note content").last().fill("Research evidence");
  await page.reload();
  await expect(page.getByLabel("Note content").last()).toHaveValue(
    "Research evidence",
  );
});
