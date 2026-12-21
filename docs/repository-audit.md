# Repository audit and baseline

## Architecture

The GitHub Pages build exports the Next.js frontend as static files. Browser workers run simulations and model fitting. The optional FastAPI backend uses the Python quant_engine package and SQLite for server-side runs. Public catalog and macro snapshots are refreshed in the Pages workflow. The UCI card extract is bundled with attribution.

## Baseline checks

Before changing calculations, `python -m pytest -q` passed 30 tests, TypeScript checking and the Pages build succeeded, and `npm run test:pages` passed 8 tests.

## Calculation differences

- Python's credit model predicts 90+ day delinquency within 12 months from monthly histories with a purged temporal split. The browser's historical UCI model predicts next-month card default with a random borrower split. These targets and datasets are not comparable.
- The previous mortgage case used equal exposures and assumed default probabilities. It did not estimate mortgage defaults from individual loan features.
- Python GBM uses NumPy PCG64 and browser GBM uses Mulberry32 with Box–Muller. Identical seeds do not imply identical random paths. Compare analytical moments and deterministic fixtures instead.
- The Python logistic pipeline imputes missing values. The browser historical model uses complete, derived numeric features. Do not compare coefficients across these pipelines without matching data, scaling and regularization.
- The previous browser waterfall has two debt tranches. The new case requires a separately reconciled three-debt-tranche deal.
