# Validation record — December 15, 2026

## Quantitative and API checks

`pytest -q`: **24 passed**. Coverage includes independently known expected-loss examples (16,000 / 35,000 / 72,000 USD), invalid probability/exposure bounds, undefined ratios, deterministic seeded simulation and its zero-volatility analytical limit, purged chronological forecast labels, naive baseline identity, duplicate price dates, positive event/incomplete/prepaid loan targets, baseline-only features, temporal credit evaluation, probability bounds, SEC as-of restatement selection, units/duration, CSV path and duplicate protection, provider outage handling and secret-safe errors, cache behavior, API persistence/snapshot hashes, immutable historical results, report run-ID/metric agreement, input budgets and duplicate scenario-name rejection.

Two non-failing upstream deprecation warnings were observed in the installed environment: Starlette's httpx TestClient compatibility path, and scikit-learn 1.10's legacy logistic `C` parameter. The environment freeze records the tested versions. Both APIs remain functional in that environment; future dependency upgrades should retain regression tests.

`ruff check backend quant_engine data reports tests`: passed after import/unused-code cleanup. Python was formatted with Ruff; frontend source with Prettier.

## Frontend production checks

`npm run typecheck`: passed. `npm run build`: passed using Next.js Webpack. Turbopack initially failed because its worker attempted a sandbox-restricted local port; the documented build/dev scripts use Webpack. No remote fonts or UI asset services are required.

## Browser checks

Chromium Playwright: **3 workflows passed** against locally running production frontend and backend.

1. Complete loop: overview, financial source inspector and ratio inputs, forecast execution and stale-settings warning, credit training/calibration, stress slider immediate recalculation, saved scenario, PDF response, run comparison and persistence after reload.
2. Tablet (820 × 1180): overview, no document horizontal overflow, dark-mode persistence, pitch mission/values.
3. Simulation execution, rendered chart axes and exact-value tooltips, heatmap formula, Escape dismissal, direct company URL, mobile (390 × 844) layout without document overflow.

Capture script reported **zero browser runtime errors** and **no tablet overflow**. Desktop (1440 × 1100) overview, Credit Lab, source inspector and tablet captures are in `docs/screenshots/`. Visual review identified missing axes/tooltips in an early chart component; it was corrected and covered by browser assertions.

## Report checks

The checked-in stress report is generated from an actual saved run, not hand-entered performance output. Its PDF text contains the correct run ID and 16,000 / 35,000 / 72,000 losses. Both pages were rendered with Poppler and visually checked for typography, wrapping, chart alignment, page numbers, disclaimer and appendix. HTML and PDF preserve the same stored results. `python -m reports.examples.generate` regenerates examples with a new saved run ID; existing run results remain unchanged.

## Interpretation limits

These checks establish calculation and application behavior, not real-world predictive validity. The demonstration credit model is trained on deliberately learnable synthetic histories. Forecast underperformance remains visible: the default ridge model can have higher holdout MAE than the naive forecast. No successful predictive superiority is claimed.

Not verified: authenticated live Alpha Vantage/FRED calls, live SEC with the owner's contact identity, Docker execution, public deployment, external validation, full accessibility conformance, cross-browser Safari/Firefox support, walk-forward stability or real-data calibration. CI configuration is included; no remote CI execution is claimed.
