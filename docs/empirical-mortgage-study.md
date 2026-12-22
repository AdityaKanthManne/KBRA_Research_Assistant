# U.S. mortgage delinquency and macroeconomic signals

## Research question

Do lagged unemployment changes and house-price growth improve quarterly forecasts of U.S. commercial-bank single-family mortgage delinquency beyond the series' own history?

This is a retrospective aggregate study. It uses actual published observations and is separate from the synthetic loan-level RMBS scenario laboratory.

## Data

- [Federal Reserve DRSFRMACBS](https://fred.stlouisfed.org/series/DRSFRMACBS) is the seasonally adjusted quarterly delinquency rate for single-family residential mortgages at all commercial banks. The [Federal Reserve definition](https://www.federalreserve.gov/releases/Chargeoff/) includes loans 30 days or more past due and still accruing, plus nonaccrual loans.
- [BLS UNRATE](https://fred.stlouisfed.org/series/UNRATE) is the monthly seasonally adjusted civilian unemployment rate. Only complete three-month quarters are averaged.
- [FHFA USSTHPI](https://fred.stlouisfed.org/series/USSTHPI) is the quarterly all-transactions U.S. house price index, not seasonally adjusted.

The frozen FRED CSV files are in `research/datasets/macro-mortgage/`. Their SHA-256 hashes are recorded in `frontend/lib/mortgage-macro-study.json`. The incomplete 2025 Q4 unemployment quarter causes the 2026 Q1 target to be excluded. No missing value is imputed.

## Design

For target quarter t, predictors are delinquency at t−1, its change from t−2 to t−1, the four-quarter unemployment change ending at t−1 and the four-quarter percentage change in the house price index ending at t−1. Rates and changes are in percentage points except house-price growth, which is percent.

The chronological split contains 84 training quarters (1991 Q3–2012 Q2), 28 validation quarters (2012 Q3–2019 Q2) and 28 test quarters (2019 Q3–2026 Q3, excluding 2026 Q1). Ridge penalties are selected by validation MSE from 0.1, 1, 10 and 100. Each model standardizes using its fitting sample. After selection, models are refit on the combined pre-test sample. Persistence predicts the previous quarter's delinquency.

## Results

| Holdout model | R² | MAE, pp | RMSE, pp |
|---|---:|---:|---:|
| Persistence | 0.911 | 0.075 | 0.108 |
| Autoregressive ridge | 0.914 | 0.075 | 0.107 |
| Macro ridge | 0.599 | 0.173 | 0.230 |

The macro model's R² change was −0.315. Mean squared-error improvement, defined as autoregressive squared error minus macro squared error, was −0.0415 pp². A paired circular four-quarter block bootstrap with 2,000 resamples and seed 42 yielded a 95% interval of [−0.0860, −0.0068] pp².

Adding unemployment alone yielded holdout R² 0.744. Adding housing alone yielded 0.790. In both the 2019 Q3–2022 Q4 and 2023 Q1 onward subperiods, the macro model had higher RMSE than the autoregressive model. The second subperiod had little target variation, making its R² unstable.

The results favor the autoregressive benchmark on this holdout. They do not establish that macroeconomic conditions are irrelevant to credit risk. The study uses revised data, and the one-quarter lag does not guarantee historical release availability. Bank portfolio composition, policy interventions and revisions can affect results. Aggregate delinquency prevalence differs from individual default probability. Coefficients are associations and cannot be used as causal stress calibrations.

## Reproduce

```bash
.venv/bin/python scripts/research_mortgage_macro.py
.venv/bin/python -m pytest -q tests/research
```

The optional `--refresh` flag replaces frozen inputs with current FRED data and reruns the study. Review changes before publishing. The generated JSON contains quarter-level forecasts, coefficients, ablations, subperiod results and source hashes.
