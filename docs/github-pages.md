# Publish the working browser demo on GitHub Pages

The repository now supports two editions: the original local FastAPI/Python application and a static, browser-only shareable demo. Pages cannot run the Python server. The published edition implements ridge forecasts, logistic credit fitting, seeded GBM, loss scenarios, saved runs and report downloads in the browser; it does not send model requests to an API.

## Publish

1. Push this repository's commits to `main` on `AdityaKanthManne/KBRA_Research_Assistant`.
2. Open **Settings → Pages → Build and deployment → Source**, and choose **GitHub Actions**.
3. Open **Actions → Deploy shareable GitHub Pages demo → Run workflow**. Later pushes to `main` build/test/deploy automatically.
4. When the deploy job succeeds, use the URL shown in the workflow's `github-pages` environment.

The expected project URL is `https://adityakanthmanne.github.io/KBRA_Research_Assistant/`. This URL is a target, not a claim that deployment has already happened. No remote publication or repository settings change was performed as part of this code change.

The Pages workflow installs Node dependencies, builds `frontend/out`, runs Chromium against a static-only preview server, uploads that exact directory and deploys it. The output includes an index page, individual route directories, all JavaScript/CSS/data assets and `.nojekyll`. Deep links such as `/KBRA_Research_Assistant/credit/` work on direct visits and refreshes. There is no SPA fallback dependency.

## Preview locally without Python

From the repository root:

```bash
npm ci --prefix frontend
npm --prefix frontend run build:pages
npm --prefix frontend run preview:pages
```

Open `http://127.0.0.1:4173/KBRA_Research_Assistant/`.

Verify the export (Chromium installed once):

```bash
cd frontend
npx playwright install chromium
npm run test:pages
```

The test command starts its own static preview server if needed. The FastAPI server is not used.

## Capabilities and storage

- Companies: same explicitly fictional data and source inspectors, bundled as public JSON.
- Forecasts: genuine client-side naive and standardized ridge regression; same chronological label purging, holdout origins and metrics as Python.
- Credit: a logistic regression fitted locally with Newton iterations and L2 penalty `1/C`, intercept unpenalized. Its inputs are baseline features and labels prepared from the synthetic monthly histories at build time. Complete raw histories remain reproducible from the Python generator in the repository. The published loan snapshot is seed 42.
- Simulation: genuine GBM paths and percentiles, with a deterministic Mulberry32/Box-Muller generator. It uses the same distribution and annualization as Python, but exact seeded paths differ from NumPy PCG64. The zero-volatility analytical result is identical.
- Stress: instant calculator, separate assumed PD, sensitivity heatmap, saved scenarios.
- Runs/reports: IndexedDB stores immutable runs, exact hashed model inputs and report records. Visitors have separate browser-local libraries. Refreshing retains runs; clearing site storage deletes them. JSON/snapshot/PDF/HTML exports can be shared as files. A URL alone does not share another visitor's saved run.
- PDF: jsPDF generates the report from stored numerical results entirely on device; HTML and JSON are downloadable as well. Browser PDF layout is distinct from the server's ReportLab renderer.
- Workers keep numerical model fitting/simulation off the main UI thread. Inputs are validated and budgets match the local demo.

The site bundles synthetic data and its own assets. It needs no API keys, Python runtime, external model service, CDN script or paid account. Live SEC/market/FRED access is unavailable in the Pages edition and the provider choice is disabled with an explanation; use the local/server edition for those adapters. All original model limitations apply. Financial and borrower information is synthetic and public.

## Repository name and custom domains

The workflow derives the project prefix from the repository name. The local build default is `/KBRA_Research_Assistant`. To build for a different project name:

```bash
NEXT_PUBLIC_BASE_PATH=/different-repository npm --prefix frontend run build:pages
```

For a custom domain hosted at its root, set `NEXT_PUBLIC_BASE_PATH` to an empty string in the workflow and locally. Build and tests must use the same prefix. Configure the custom domain separately in GitHub Pages settings; none is configured here.

## Regenerate the public synthetic input snapshot

With the Python project dependencies installed, run from the repository root:

```bash
python scripts/export_browser_demo.py
```

The exporter records synthetic companies/prices, eligible loan labels, censoring counts and independent Python reference results. The browser does not use reference metrics as outputs; regression tests compare newly computed browser results with them. No user files, environment variables, credentials or restricted data are included.

## Official documentation

- [Next.js static exports](https://nextjs.org/docs/app/guides/static-exports)
- [Create a GitHub Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
- [Custom GitHub Pages workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
