# Mathematical models

## Default models

Logistic regression estimates p = 1 / (1 + exp(-z)), with z = β₀ + Σ βⱼ(xⱼ − μⱼ)/sⱼ. Means and scales come from training data. Penalized likelihood uses an L2 penalty on slopes. Odds ratios are exp(βⱼ) per training standard deviation. Approximate coefficient intervals use the inverse penalized information matrix and omit model-selection uncertainty. Probit uses the standard normal CDF. CART uses recursive impurity splits and the forest bags trees with random feature subsets. Gradient boosting fits 40 shallow Newton-updated trees with learning rate 0.1. The exponential survival model estimates a constant monthly hazard exp(z) using event times and right-censoring at 12 months. Its 12-month probability is 1 − exp(−12 exp(z)).

## Transmission and loss

The log-odds shift is 0.20 Δunemployment − 0.08 ΔGDP − 0.025 Δhousing + 0.06 rate shock/100. Economic changes are percentage points from baseline and the rate shock is in basis points. These coefficients are assumed. Each stressed probability is sigmoid(logit(p) + shift). Expected loss is Σ EADᵢ pᵢ (1 − recovery).

A Gaussian one-factor model draws Xᵢ = √ρ Z + √(1 − ρ) εᵢ. Default occurs when Xᵢ < Φ⁻¹(pᵢ). Loss is the sum of defaulted exposures times LGD. Common random numbers support scenario comparisons. The sample standard deviation measures unexpected loss, and its division by √(N − 1) estimates the standard error of the sample mean. ES99 averages the largest 1% of losses. Tail estimates are sensitive to sample size.

## Monthly waterfall

Annual conditional default and prepayment rates convert to monthly rates as 1 − (1 − annual rate)^(1/12). Constant default hazard is applied to surviving balances. Scheduled amortization and prepayments follow defaults. Recoveries enter after the configured lag. Available cash pays fees and debt interest, then principal according to the configured priority and trigger rules. The reserve covers designated shortfalls and is released at termination. Residual cash goes to equity. Static tranche impairment allocates principal losses from equity upward and excludes cash flow support. The two calculations answer different questions.
