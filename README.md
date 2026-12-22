# KBRA_Research_Assistant

# Credit Research Workbench

**Quantitative research with transparent assumptions.**

An independent portfolio research application by **Aditya Kanth Manne**. Explore financial evidence, evaluate forecasts and loan delinquency models, stress default-loss assumptions, and export reproducible research notes.

![Credit Research Workbench shareable webpage](docs/screenshots/pages-overview.png)

## Empirical mortgage research

The opening research brief evaluates whether unemployment and house prices improve forecasts of U.S. bank mortgage delinquency. The chronological holdout favors the autoregressive benchmark (R² 0.914 versus 0.599 for the macro model). The study uses revised aggregate data and does not estimate individual loan default probabilities.

Follow **Research brief → Study design → Data & sources → Model evaluation** for the evidence, then explore the separate hypothetical stress laboratory. [Study, sources and reproduction instructions](docs/empirical-mortgage-study.md).

![Analyst research brief](docs/screenshots/analyst-research-brief.png)

> Independent portfolio research prototype. No affiliation with or endorsement by KBRA is implied. Demonstration companies, financials, prices, and loans are synthetic. This application does not issue credit ratings or establish real-world investment or credit performance.

## Flagship mortgage research lab

**Economic Stress Transmission in Residential Mortgage Portfolios** is an independent quantitative research case by Aditya Kanth Manne. Launch the case from Overview, then navigate Data, Modeling, Simulation, Structured finance, Validation, Experiments and Reports. Presentation, Analyst and Researcher modes share the same session.

The lab fits logistic, probit, decision-tree, random-forest, gradient-boosting and exponential-survival models on a synthetic cohort or a locally imported mortgage CSV. It supports assumed macro shocks, correlated default simulation, monthly cash flows, reverse stress searches and downloadable PDF, CSV and JSON results. Public BLS and FHFA observations can populate two scenario inputs. They do not estimate the transmission coefficients.

The case is hypothetical. The separate UCI card benchmark has a different target and cannot validate mortgage defaults. The project has no KBRA affiliation and produces no official ratings.

[Methodology](docs/research_methodology.md) · [Mathematics](docs/mathematical_models.md) · [Data dictionary](docs/data_dictionary.md) · [Validation](docs/model_validation.md) · [Benchmarks](docs/performance_benchmarks.md) · [Interview walkthrough](docs/interview_walkthrough.md)

![Mortgage research overview](docs/screenshots/mortgage-overview.png)

## Interactive Pages workspace

Start with **Launch Credit Stress Test** for the hypothetical $500M mortgage case. The case compares baseline and stressed losses using common random draws, links p99 losses to a calibrated monthly waterfall, and exposes calculation traces. The sidebar links to historical validation, scenarios, model cards, reports and market research.

**Historical credit data** comes from I-Cheng Yeh, *Default of Credit Card Clients* (2009), [UCI DOI](https://doi.org/10.24432/C55S3H), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The bundled extract contains 30,000 records with derived payment and credit-limit features. It excludes identifiers and demographics. The random 60/20/20 borrower split uses seed 42. Predictors cover April–September 2005 and the target is next-month default. Origination dates are unavailable, so out-of-time validation is unavailable. These card records do not calibrate the hypothetical mortgage case.

To reproduce the extract, download the [official UCI archive](https://archive.ics.uci.edu/static/public/350/default+of+credit+card+clients.zip), install `xlrd` in a local Python environment, and run `python scripts/build_historical_credit.py /path/to/archive.zip` from the repository root. The extract records the source workbook SHA-256.

The single-page workspace includes a browser-based Monte Carlo studio with seeded GBM paths, playback, seven chart views, path export and saved runs. The credit studio fits a logistic model to synthetic loans and exposes threshold diagnostics. Economic scenarios simulate correlated portfolio losses and can transfer a selected loss percentile to the monthly waterfall.

The workspace also includes a draggable regression sandbox, an alpha signal builder and a chronological OLS/ridge/lasso comparison on loaded prices. Research notes and activity are stored in the current browser. Use **Download entire page** to share a static copy of the current workspace.

The economic sensitivities and portfolio assumptions are illustrative. The mortgage lab includes logistic, probit, tree, forest, gradient-boosting and survival models. The survival model assumes a constant hazard over the 12-month horizon.

## What works

- **Overview:** calculated company snapshot, illustrative loss comparison, saved experiments and guided demo.
- **Companies:** three fictional issuers; annual financial statements; formula-based credit indicators; click-to-inspect source provenance; price-range controls. Explicit live SEC search and point-in-time financial facts.
- **Forecast Lab:** naive and ridge return forecasts, identical purged chronological holdout, MAE/RMSE and baseline comparison, residuals and coefficients. Seeded GBM simulations with configurable drift, volatility, horizon and paths.
- **Credit Lab:** 12-month 90+ day delinquency logistic model on synthetic monthly loan histories; censoring rules, temporal and loan-disjoint evaluation; AUC, Brier score, precision, recall, cohort rates and calibration. Separate assumed-PD loss calculator, stress scenarios and clickable sensitivity heatmap.
- **Research Runs:** append-only saved configurations, exact input snapshots, SHA-256 provenance, source fingerprints, side-by-side comparison, configuration duplication and JSON export.
- **Reports:** actual stored-result PDF and HTML reports. Includes metrics, assumptions, chart (PDF), limitations and reproducibility appendix.
- **Pitch:** attributed KBRA mission/values context, independent project vision, author, internship link and five-minute walkthrough.
- Responsive light/dark interface, loading/error states and keyboard-accessible modal controls.

## Publish the working webpage on GitHub Pages

A browser-only edition runs the research workflow **without Python, API keys or a hosted backend**. Forecasts, credit fitting, Monte Carlo, stress testing and downloadable reports execute on the visitor's device. Saved runs persist in that browser using IndexedDB.

1. Push the commits to `main`.
2. In the GitHub repository, open **Settings → Pages → Source → GitHub Actions**.
3. Run **Actions → Deploy shareable GitHub Pages demo → Run workflow**. Subsequent pushes deploy automatically after static-site checks pass.

Expected published address: **https://adityakanthmanne.github.io/KBRA_Research_Assistant/** (available after your deployment succeeds).

Preview the exact static edition locally:

```bash
npm ci --prefix frontend
npm --prefix frontend run build:pages
npm --prefix frontend run preview:pages
```

Open [the Pages preview](http://127.0.0.1:4173/KBRA_Research_Assistant/). Live credentialed providers remain in the local/server edition. Browser-local runs are shared through exports, rather than shared storage. See the [publication guide and implementation details](docs/github-pages.md).

## Run locally

Requirements: Python **3.11+** (tested on 3.14), Node **20.9+** (tested on 20/22), and npm. Python 3.12 and Node 22 are used in CI/Docker. Start from the repository root.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e '.[test]'
cp .env.example .env
```

No API keys are needed. Terminal one:

```bash
source .venv/bin/activate
set -a
source .env
set +a
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

Terminal two:

```bash
cd frontend
npm ci
npm run dev
```

Open [the application](http://localhost:3000) and [interactive API docs](http://127.0.0.1:8000/docs). In a fresh database, model results start empty. Run a model to create an immutable experiment. SQLite initializes automatically in `runtime/workbench.sqlite3` and survives server restarts.

Production build (local only):

```bash
cd frontend
npm run build
npm start
```

Alternatively:

```bash
docker compose up --build
```

Docker binds ports to localhost and stores research runs in a named volume. Docker configuration is supplied; container execution was not verified in the development environment. Set `BACKEND_URL` at frontend **build** time if changing its destination, because Next.js writes the proxy rewrite into the build manifest.

## Five-minute demonstration

1. Open Overview and choose **Guided demo**.
2. Companies: click revenue `820` in the financial statements to inspect its synthetic provenance. Other companies are available through search.
3. Forecast Lab: run ridge and inspect MAE versus the naive baseline. Change parameters to see the outdated-result warning. Try Monte Carlo simulation.
4. Credit Lab: train the model and examine holdout calibration, cohort event rates and censored records. Explain why delinquency is separate from default.
5. Move PD or LGD sliders. Inspect the sensitivity cell at PD 4% and LGD 40%. The default $1m exposure gives $16,000 expected loss. Save the scenario run.
6. Generate a report from the saved run. Open the PDF or HTML. Compare two runs or duplicate one configuration.
7. Read Pitch for the independent project context and future work.

![Credit Lab and stress studio](docs/screenshots/credit-lab.png)

A checked-in [example PDF](reports/examples/stress-research-note.pdf), [HTML report](reports/examples/stress-research-note.html) and [saved result JSON](reports/examples/stress-run.json) are available without running the application. These examples preserve their original run IDs and code fingerprints.

## Architecture

```mermaid
flowchart LR
  UI[Next.js / TypeScript / Recharts] -->|same-origin proxy| API[FastAPI / Pydantic]
  API --> Providers[SEC / Alpha Vantage / FRED / CSV / demo]
  API --> Quant[Python / NumPy / pandas / scikit-learn]
  Quant --> Runs[SQLite runs + exact input snapshots]
  Runs --> Reports[PDF + HTML research notes]
```

The numerical engine is callable without FastAPI:

```bash
python -m quant_engine forecast
python -m quant_engine simulation
python -m quant_engine credit
```

Core API endpoints: `/api/companies/search`, `/api/companies/{cik}`, `/api/companies/{cik}/facts`, `/api/markets/{symbol}/prices`, `/api/economics/{series_id}`, `/api/forecast/run`, `/api/simulation/run`, `/api/credit/train`, `/api/credit/stress`, `/api/runs`, `/api/runs/{id}/snapshot`, `/api/reports`, `/api/health`. OpenAPI documents typed request bounds. Numerical endpoints use synthetic inputs in this release.

## Optional live data

- **SEC:** set `SEC_USER_AGENT` to an identifying application name and real contact email. On Companies, choose Live SEC EDGAR and search an issuer. Select an analysis date and refresh. Facts are filtered by filing availability before restatement selection. Unsupported concepts remain unavailable. Aggregate live debt is deliberately not guessed.
- **Alpha Vantage:** set `ALPHA_VANTAGE_API_KEY`; request `/api/markets/AAPL/prices?mode=live&start=2025-01-01&end=2025-12-31`. This adapter returns compact, unadjusted daily OHLCV, not total returns. Premium adjusted prices are not implemented.
- **FRED:** set `FRED_API_KEY`; request `/api/economics/UNRATE`. Current-vintage observations are not suitable for point-in-time historical backtests.
- **CSV:** `LocalCSVProvider(directory)` reads symbol-named CSVs with `date,close` and optional adjustment metadata. Keep restricted input under gitignored `data/private/`.

The application never falls back silently to synthetic data inside a live response. Live requests require connectivity and provider access; credentialed calls were not tested. No restricted datasets or market history are redistributed.

## Validation

```bash
source .venv/bin/activate
pytest -q
cd frontend
npm run typecheck
npm run build
npx playwright install chromium
# With both local servers running:
npm test
```

Python dependency versions used for verification are recorded in `requirements.lock` (an environment freeze, not a universal cross-platform solver lock); npm versions are locked by `frontend/package-lock.json`. GitHub Actions runs analytical/API checks, production compilation and Chromium workflows. See [validation evidence](docs/model-validation.md).

## Research documentation

- [Build plan and release scope](docs/build-plan.md)
- [Model formulas, targets and evaluation](docs/methodology.md)
- [Data provenance and official references](docs/data-sources.md)
- [Architecture and storage](docs/architecture.md)
- [Portfolio pitch and demo script](docs/pitch.md)
- [AI-assisted development and review](docs/ai-assisted-development.md)
- [Known limitations and remaining work](docs/limitations.md)

## Scope and remaining work

This is the first portfolio release, covering the core research loop. Synthetic validation demonstrates implementation behavior. Real-data validation, walk-forward stability, licensed loan ingestion, persistent normalized provider observations, and production authentication/job controls remain outstanding. Production-grade empirical validation, detailed legal waterfall terms and optional external AI commentary remain future work. The current waterfall and model reviewer are hypothetical and rule based respectively.

KBRA context is attributed to its [official overview](https://www.kbra.com/company/overview), [published values](https://www.kbra.com/company/corporate-social-responsibility), and [2027 internship posting](https://job-boards.greenhouse.io/krollbondratingagency/jobs/8974231002), reviewed December 15, 2026. The application uses an original identity and a plain linked KBRA name.

## Live investment research workspace

The homepage now opens the security dashboard, with a model lab and drag-and-drop report builder. Live company search, SEC annual/quarterly filings and market prices require the FastAPI research service. GitHub Pages needs a separately hosted HTTPS backend configured through the `RESEARCH_API_URL` Actions variable. CSV prices and financial JSON can also be imported directly. See the [setup and publishing guide](docs/live-research.md).
