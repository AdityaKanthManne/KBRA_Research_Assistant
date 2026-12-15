# Model methodology

All public demonstration series are synthetic, generated with fixed seeds. They are not actual prices, issuer financials, or borrower data. The default analysis cutoff is 2025-12-31. Observations can lag the current date deliberately.

## Financial analysis

Operating margin = operating income / revenue; net margin = net income / revenue; revenue growth = current / prior comparable annual revenue − 1; interest coverage = operating income / interest expense; debt/assets = debt / assets; current ratio = current assets / current liabilities; FCF = operating cash flow − capital expenditure. Expenditures are positive outflows. Ratios require matching period ends and positive denominators; undefined results stay unavailable. No EBITDA approximation is invented. SEC aggregate debt is not constructed from potentially overlapping concepts. Synthetic debt is explicitly provided.

## Forecasts

Question: can a regularized linear return model improve on the last-price forecast? Target at origin t is close[t+h]/close[t]−1. Features available at the origin's close: one-day simple return, price/trailing-mean − 1, and trailing simple-return sample standard deviation. A training-only StandardScaler precedes Ridge with configurable α. The naive model predicts zero return. Price predictions are close[t] × (1 + predicted return).

The first 80% of eligible origins define the development period; the final 20% are an untouched chronological holdout. Training labels whose end overlaps the first holdout origin are purged. Holdout origins are spaced h trading days apart. No hyperparameter optimization occurs. Both models use identical periods and targets. The saved point forecast uses the same training-fitted model and the latest feature vector, without a post-holdout refit. Coefficients are return change per standardized feature. Residual = actual price − predicted price.

Metrics: MAE and RMSE in USD; directional accuracy compares the sign of the predicted return to realized return. For the naive zero-return forecast this metric is generally zero, rather than randomly assigning an up/down direction. No forecast interval coverage is claimed because point models do not estimate intervals. A single split is implemented; walk-forward robustness is deferred.

## Geometric Brownian motion

S[t+1] = S[t] exp((μ − σ²/2)/252 + σ Z/√252), independent standard normal Z. μ is annual arithmetic drift, σ annual volatility, days are trading days, and 252 trading days represent one year. Inputs are explicit assumptions, not estimates presented as market forecasts. Outputs: pointwise 5/25/50/75/95 percentiles, twelve sample paths in JSON, terminal percentiles, and fraction ending below the initial value. Constant volatility and normal increments exclude jumps and fat tails. Simulation percentiles have no guaranteed predictive coverage.

## Delinquency event model

Question: among current loans at a baseline, which become at least 90 days delinquent within 12 months? Each unique synthetic loan contributes one baseline. Features: baseline LTV (%), DTI (%), score, loan age (months), rate (%). Labels inspect monthly follow-up after baseline through the 12-month anniversary. An observed event before prepayment is positive, even with truncated later observation. Non-events require twelve observations through the anniversary. Prepayment before the event and incomplete negative follow-up are censored, not labeled zero. Conflicting duplicate loan/date records cause an error; exact duplicate rows are removed.

Training baselines have outcome-window ends before 2021-01-01 (2015–2019); 2020 is a purge gap. Evaluation baselines are 2021–2023 and belong to disjoint loan IDs. Future performance never replaces baseline features. Median imputation, scaling, and logistic regression are fitted to training loans only. C is inverse regularization strength. The run stores coefficients per training standard deviation, intercept, medians, means and scales, sufficient to reconstruct predictions.

Metrics: holdout ROC AUC, Brier mean squared probability error, precision and recall at a fixed 0.5 threshold, mean predicted probability, observed event rate, equal-count eight-bin calibration, and annual cohort event rates. Zero-positive predictions have precision zero. AUC and Brier are not percentages. Synthetic label generation deliberately contains a learnable relationship; validation shows implementation behavior, not real-world credit quality. No post-hoc calibration fitting, competing-risk estimator or external validation is implemented.

## Expected loss and stress

EL = PD × LGD × EAD, with PD and LGD fractions in [0,1] and nonnegative EAD in USD. All scenarios have a common 12-month horizon. Default examples: 0.04 × 0.4 × 1,000,000 = 16,000; adverse 35,000; severe 72,000. PD is entered separately and is never taken from the delinquency model. LGD is one minus assumed recovery. Exposure is static; no discounting, dependence, migration, or recovery timing. Heatmap cells apply exactly the same formula and reveal all inputs on selection. Saving preserves current assumptions and calculated losses.

## Browser-native Pages edition

The static edition uses the same synthetic price observations and point-in-time loan labels as the Python edition. Ridge solves `(X'X + αI)β = X'(y − mean(y))` on training-standardized features, with the intercept unpenalized. Logistic regression uses Newton updates on summed negative log likelihood plus `||β||²/(2C)`; the intercept is unpenalized, standardization is training-only, and convergence failure produces an error rather than a saved successful run. Standardization uses population variance, matching scikit-learn StandardScaler. Eligible synthetic loans have no missing features, so no browser imputation is needed. Published labels and exclusion counts are prepared by the Python target constructor from the monthly histories; browser input snapshots preserve the exact derived inputs.

The browser's GBM uses the same arithmetic drift and 252-day convention with Mulberry32 uniforms and Box-Muller normals. It is deterministic within the browser engine, but seeded sample paths differ from NumPy PCG64. Do not compare exact simulation percentiles across engines as if the PRNG were identical. Analytical zero-volatility behavior and probability bounds are tested independently. Forecast MAE/RMSE/baseline errors match Python reference results within numerical tolerance; logistic probability and discrimination metrics are compared within solver tolerance. All original research limitations remain in force.
