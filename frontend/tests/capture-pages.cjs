const { chromium } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1100 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().includes("/api/"))
      errors.push("Unexpected API request: " + r.url());
  });
  await page.goto("http://127.0.0.1:4173/KBRA_Research_Assistant/credit/");
  await page.getByRole("button", { name: "Train credit model" }).click();
  await page
    .getByRole("heading", { name: "Calibration · predicted vs observed" })
    .waitFor();
  await page.screenshot({
    path: "../docs/screenshots/pages-credit.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.getByRole("link", { name: "Forecast Lab", exact: true }).click();
  await page.getByRole("button", { name: "Run analysis", exact: true }).click();
  await page.getByText("Implied point forecast").waitFor();
  await page.getByRole("link", { name: "Overview", exact: true }).click();
  await page
    .getByRole("heading", { name: "Northstar Industrial Co." })
    .waitFor();
  await page.screenshot({
    path: "../docs/screenshots/pages-overview.png",
    fullPage: true,
    animations: "disabled",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "../docs/screenshots/pages-mobile.png",
    fullPage: true,
    animations: "disabled",
  });
  console.log(
    JSON.stringify({
      errors,
      mobileOverflow: await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
    }),
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
