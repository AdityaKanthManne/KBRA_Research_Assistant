const { chromium } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:3000/");
  await page
    .getByRole("heading", { name: "Northstar Industrial Co." })
    .waitFor();
  await page.screenshot({
    path: "../docs/screenshots/overview.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Credit Lab", exact: true }).click();
  await page.getByRole("button", { name: "Train credit model" }).click();
  await page
    .getByRole("heading", { name: "Calibration · predicted vs observed" })
    .waitFor({ timeout: 90000 });
  await page.screenshot({
    path: "../docs/screenshots/credit-lab.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Companies", exact: true }).click();
  await page.getByRole("button", { name: "820", exact: false }).first().click();
  await page.screenshot({
    path: "../docs/screenshots/source-inspector.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close inspector" }).click();
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto("http://127.0.0.1:3000/");
  await page
    .getByRole("heading", { name: "Northstar Industrial Co." })
    .waitFor();
  await page.screenshot({
    path: "../docs/screenshots/tablet.png",
    fullPage: true,
  });
  console.log(
    JSON.stringify({
      errors,
      tabletOverflow: await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    }),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
