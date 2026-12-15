# Credit Research Workbench — build plan

Scope: first portfolio release (releases 1–4). Build an independent, local-first research application, without deployment or external service changes. Preserve the original README title in the replacement overview.

1. Foundation: Next.js / TypeScript design system, FastAPI, migrated SQLite registry, point-in-time SEC adapter, explicit synthetic demonstration fixtures, companies and source inspector.
2. Forecasting: naive and ridge return forecasts on an identical chronological holdout; geometric Brownian motion with fixed seeds; immutable saved runs and reproducibility metadata.
3. Credit: synthetic monthly loan histories; explicit 12-month 90-day-delinquency labels, censored follow-up, temporal and loan-disjoint splits, logistic regression, calibration, separate assumed-PD expected loss and stress sensitivity.
4. Reports and pitch: stored-result PDF/HTML reports, run comparison and configuration duplication, attributed company context, guided demo, installation and model documentation.
5. Verification: analytical and API tests; frontend type/build and browser interaction checks; PDF rendering. Record evidence and limitations.

Deferred: Alpha Lab/backtesting, structured finance, gradient boosting, AI commentary, registered Freddie Mac ingestion, FRED vintages, multi-user authentication and hosted deployment. Do not advertise these as implemented.

Acceptance: runs without keys; every visible action works; model outputs come from Python; provenance and uncertainty are visible; saved results and downloads match; meaningful tests pass.

## Implementation outcome

- Releases 1–4 core research loop implemented: shell, source inspector, provider interfaces, forecasts, GBM, synthetic delinquency model, stress testing, immutable registry, comparison, PDF/HTML reports and attributed pitch.
- Verification: 24 Python/API tests, 3 Chromium workflows, frontend production build/type check, source lint and PDF/screenshot visual review. See model-validation.md for exact scope.
- Adjustments: fictional demo issuers avoid presenting generated figures as real company data; plain KBRA name avoids unverified trademark asset redistribution; portable ReportLab PDF rendering replaces a headless HTML-to-PDF dependency; raw immutable snapshots replace a duplicated normalized warehouse for this release.
- Remaining limitations and deferred releases are explicitly recorded in limitations.md. No deployment or external service mutation was performed.

## Follow-up — shareable GitHub Pages application

Requested adaptation: publish a working webpage without a hosted Python service. Added a static Next.js export, repository-prefix deep links, owned synthetic input bundle, browser-worker numerical models, IndexedDB immutable research library, client PDF/HTML/JSON downloads and a build/test/deploy Pages workflow. The local/server edition remains available. Live credentialed providers are explicitly unavailable in the static edition. Publication instructions are in github-pages.md.
