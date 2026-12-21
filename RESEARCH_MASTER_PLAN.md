Aditya, I would build this as **your flagship quantitative research case study** within the existing KBRA Research Assistant platform.

The objective is to demonstrate that you can independently formulate a financial research question, develop quantitative models, challenge their assumptions, validate their performance and communicate your findings.

The entire experience should feel like a research project you developed and are presenting to a senior quantitative modeling team.

Below is the complete instruction set you can paste into your Codex agent.

---

# CODEX MASTER INSTRUCTIONS

## Project — Credit Risk Transmission and Structured Finance Stress Testing

**Repository:** `AdityaKanthManne/KBRA_Research_Assistant`  
**Author:** Aditya Kanth Manne  
**Project type:** Independent quantitative research portfolio  
**Deployment:** Existing GitHub Pages website  
**Design standard:** Apple-inspired financial research application

---

## 1. Primary instructions

Continue developing my existing KBRA Research Assistant repository.

Before making modifications:

1. Inspect the entire repository.
2. Understand the existing architecture, mathematical models, data pipelines, visualization components and deployment workflow.
3. Identify existing functionality that can be reused.
4. Preserve the existing working features.
5. Identify inconsistencies between the Python research implementation and browser implementation.
6. Create a development branch.
7. Establish baseline automated tests before modifying existing calculations.
8. Implement the following research case study as the primary experience of the website.

Do not rebuild the entire application unnecessarily.

Do not stop after creating a development plan. Implement the functionality, execute tests, resolve failures, verify the user interface and prepare the changes for deployment.

All financial calculations must be functional, reproducible and mathematically defensible.

Do not hardcode model performance, research findings, simulation results, validation outcomes or financial conclusions.

---

# 2. Flagship research case study

Create a dedicated research case titled:

## Economic Stress Transmission in Residential Mortgage Portfolios

### Research question

> How do changes in macroeconomic conditions affect borrower default probabilities, portfolio credit losses and the resilience of structured finance securities?

### Secondary research questions

1. Which borrower characteristics contribute most to mortgage delinquency?
2. How sensitive are estimated default probabilities to unemployment and housing market conditions?
3. How does default correlation affect extreme portfolio losses?
4. How does uncertainty in recovery rates influence tranche performance?
5. At what level of collateral deterioration does senior principal experience impairment?
6. How reliable are the models under alternative assumptions?
7. Which assumptions contribute most to uncertainty in the final results?

The entire research experience must follow a connected quantitative workflow.

```mermaid
flowchart TD
    A[Research Question] --> B[Data Acquisition]
    B --> C[Data Quality Assessment]
    C --> D[Exploratory Analysis]
    D --> E[Feature Engineering]
    E --> F[Credit Risk Estimation]
    F --> G[Model Comparison]
    G --> H[Macroeconomic Stress Testing]
    H --> I[Monte Carlo Simulation]
    I --> J[Portfolio Loss Distribution]
    J --> K[Cash Flow Waterfall]
    K --> L[Tranche Risk Analysis]
    L --> M[Reverse Stress Testing]
    M --> N[Independent Validation]
    N --> O[Research Conclusions]
    O --> P[Research Report]
```

Each stage must consume the appropriate outputs from the preceding stages.

---

# 3. Redesign the website navigation

Create a persistent, collapsible navigation sidebar.

Organize the website into the following sections.

| Section | Modules |
|---|---|
| Overview | Research dashboard, featured case study |
| Research | Research question, methodology, hypotheses |
| Data | Data explorer, quality, lineage, transformations |
| Modeling | Credit models, regression, model comparison |
| Simulation | Monte Carlo, portfolio risk, economic scenarios |
| Structured finance | Deal builder, waterfall, tranche analysis |
| Validation | Diagnostics, sensitivity, robustness, automated tests |
| Experiments | Experiment history, comparison, model versions |
| Reports | Research findings, report generation |
| Additional tools | Existing stock research and Alpha Builder |
| About | Author, methodology, limitations, GitHub |

Preserve existing modules and integrate them into this navigation.

Credit research must receive the highest visual priority.

---

# 4. Build three application modes

Add a mode selector in the top navigation.

## A. Presentation Mode

Designed for recruiters and hiring managers.

- Guided three-minute demonstration.
- Minimal technical clutter.
- Preconfigured research case.
- Interactive financial results.
- Key findings.
- Research limitations.
- Downloadable research report.

## B. Analyst Mode

Designed for financial analysts.

- Editable model assumptions.
- Scenario comparisons.
- Interactive visualizations.
- Financial tables.
- Simulation controls.
- Data exports.

## C. Researcher Mode

Designed for quantitative researchers.

- Mathematical equations.
- Parameter estimation.
- Statistical diagnostics.
- Model coefficients.
- Source code references.
- Intermediate calculations.
- Model validation.
- Experiment reproducibility.
- Data lineage.

All three modes must use the same calculation engine.

Changing modes must preserve the active research session.

---

# 5. Establish the research hypotheses

Create a dedicated Research Hypotheses page.

Implement the following hypotheses as testable research propositions.

| ID | Hypothesis |
|---|---|
| H01 | Higher loan-to-value ratios are associated with higher delinquency probabilities. |
| H02 | Higher debt-to-income ratios are associated with increased credit risk. |
| H03 | Lower credit scores are associated with higher delinquency probabilities. |
| H04 | Deteriorating employment conditions are associated with increased mortgage delinquency. |
| H05 | Increased default correlation raises extreme portfolio loss estimates under the specified model. |
| H06 | Lower recovery rates increase expected credit losses. |
| H07 | Delayed recoveries increase liquidity pressure within the waterfall. |
| H08 | Nonlinear models may improve predictive performance relative to logistic regression. |
| H09 | Cost-sensitive threshold selection may reduce total decision cost. |
| H10 | Credit enhancement protects senior tranches until subordinate protection is exhausted. |

For every hypothesis display:

- Research objective.
- Required data.
- Statistical or financial methodology.
- Null and alternative hypotheses where applicable.
- Expected relationship.
- Actual calculated evidence.
- Uncertainty.
- Research conclusion.
- Limitations.

Use appropriate statuses.

- Supported by current evidence
- Insufficient evidence
- Contradicted by current evidence
- Not yet evaluated
- Demonstrated under assumed scenario

Do not present mathematical identities or synthetic scenario behavior as independent empirical discoveries.

---

# 6. Build the financial data pipeline

Support two distinct research datasets.

## Dataset A — Synthetic research portfolio

Create a reproducible mortgage portfolio generator.

### Default configuration

| Parameter | Default |
|---|---:|
| Portfolio balance | $500,000,000 |
| Number of loans | 2,500 |
| Simulation seed | 42 |
| Mortgage type | Fixed rate |
| Average mortgage rate | 6.5% |
| Remaining maturity | 240 months |
| Base annual default assumption | 3% |
| Base recovery assumption | 60% |
| Recovery lag | 6 months |
| Annual prepayment assumption | 8% |

Portfolio balances must reconcile exactly to the configured total.

Generate realistic, internally consistent relationships between borrower characteristics using documented assumptions.

### Required fields

```text
loan_id
origination_date
observation_date
original_balance
current_balance
interest_rate
original_term
remaining_term
credit_score
loan_to_value
debt_to_income
loan_age
property_value
property_type
occupancy_type
geographic_region
employment_status
delinquency_status
default_flag
default_date
recovery_amount
recovery_date
prepayment_flag
```

Generate independent training and evaluation cohorts.

Clearly label all synthetic observations throughout the application.

## Dataset B — Historical credit research

Investigate and implement suitable publicly accessible financial datasets.

Prioritize:

- Public mortgage performance datasets where licensing permits.
- Public consumer credit datasets.
- Federal Reserve economic data available without authentication.
- Bureau of Labor Statistics public data.
- Federal Housing Finance Agency housing indicators.
- Public economic time-series downloads.

Use only verified, accessible sources.

Do not introduce API keys, demo credentials, paid subscriptions or required user accounts for the default experience.

When loan-level historical data is unavailable without registration, implement a documented local CSV importer and use an appropriate openly available historical credit dataset for a separate empirical benchmark.

Do not represent consumer credit observations as residential mortgage observations.

Do not silently substitute synthetic observations for historical data.

---

# 7. Build the Data Quality and Lineage Explorer

Create a financial data inspection interface displaying:

- Dataset source.
- Retrieval timestamp.
- Dataset version.
- Observation count.
- Feature count.
- Missing values.
- Duplicate observations.
- Invalid records.
- Distribution changes.
- Outlier detection.
- Data transformations.
- Excluded observations.
- Training and testing periods.

Create interactive charts for:

- Credit score distribution.
- Loan balance distribution.
- LTV distribution.
- DTI distribution.
- Geographic exposure.
- Delinquency by borrower segment.
- Default rates by origination period.
- Correlation heatmap.

Each transformation must include an explanation of why it was applied and how many observations it affected.

Implement automated checks for target leakage and future information entering model features.

---

# 8. Develop the Credit Risk Modeling Laboratory

Implement the following models using a common training and evaluation interface.

| Model | Implementation priority |
|---|---|
| Logistic regression | P0 |
| Decision tree | P0 |
| Random forest | P0 |
| Probit regression | P1 |
| Gradient boosting | P1 |
| Survival analysis | P2 |

Reuse existing implementations where appropriate.

### Logistic regression

Display the mathematical formulation.

\[
P(Y=1|X)=\frac{1}{1+e^{-z}}
\]

\[
z=\beta_0+\sum_{i=1}^{n}\beta_iX_i
\]

Allow the user to inspect:

- Model intercept.
- Estimated coefficients.
- Odds ratios.
- Feature scaling.
- Regularization.
- Model convergence.
- Feature importance.
- Probability estimates.
- Appropriate statistical uncertainty estimates.

Define the prediction target explicitly.

Distinguish between delinquency and default. Do not feed a delinquency probability into a default-loss model without a documented and validated conversion or an explicitly labeled modeling assumption.

### Data splitting

Where observation dates exist, use chronological training, validation and testing periods.

Default target proportions:

- Training — 60%
- Validation — 20%
- Testing — 20%

Prevent borrower leakage across partitions where relevant.

Fit preprocessing transformations using training data only.

Use validation data for model selection and threshold optimization.

Preserve the final test dataset for independent evaluation.

For datasets without reliable timestamps, use an appropriate documented alternative and disclose the limitation.

---

# 9. Build the Model Comparison Arena

Compare models using identical evaluation observations.

Display:

| Metric | Required |
|---|---|
| Accuracy | Yes |
| Precision | Yes |
| Recall | Yes |
| F1 score | Yes |
| ROC-AUC | Yes |
| PR-AUC | Yes |
| Brier score | Yes |
| Log loss | Yes |
| Calibration curve | Yes |
| Confusion matrix | Yes |
| Decision cost | Yes |
| Training time | Yes |
| Prediction time | Yes |
| Model complexity | Yes |

Create interactive visualizations for:

- ROC curves.
- Precision-recall curves.
- Calibration curves.
- Feature importance.
- Model disagreement.
- Performance across borrower segments.

Allow users to select two models and investigate individual loans where the predictions disagree.

Do not automatically recommend the most complex model.

Provide evidence-based recommendations considering discrimination, calibration, stability, interpretability and operational cost.

---

# 10. Investigate the existing model's poor recall

The existing website previously produced approximately the following results on its synthetic evaluation dataset.

```text
True Positives: 3
True Negatives: 452
False Positives: 4
False Negatives: 43
Recall: 6.5%
Accuracy: 90.6%
```

First reproduce these results where the original dataset and implementation remain available.

Preserve this as a baseline experiment.

Create a dedicated research investigation titled:

## Why High Classification Accuracy Can Conceal Credit Risk

Build a threshold optimization interface.

### Adjustable parameters

| Parameter | Default |
|---|---:|
| Classification threshold | 0.50 |
| False-negative cost | 5 units |
| False-positive cost | 1 unit |
| Review capacity | Configurable |

Calculate:

\[
Cost=C_{FN}FN+C_{FP}FP
\]

Display:

- Decision cost versus threshold.
- Precision versus threshold.
- Recall versus threshold.
- Review workload.
- Missed credit events.
- Recommended validation threshold.
- Independent test performance.

For the original confusion matrix, verify the following.

```text
Decision cost = (43 × 5) + (4 × 1)
Decision cost = 219
```

Do not claim improved financial profitability from abstract cost units.

Allow the user to configure documented monetary assumptions separately.

---

# 11. Build the Economic Scenario Laboratory

Create four predefined economic scenarios.

All values below are hypothetical stress-testing inputs.

| Variable | Baseline | Mild recession | Severe recession | Extreme stress |
|---|---:|---:|---:|---:|
| Unemployment | 4% | 6% | 9% | 13% |
| GDP growth | 2.5% | 0% | −3% | −6% |
| Housing price change | 3% | −5% | −20% | −35% |
| Interest rate shock | 0 bps | 100 bps | 250 bps | 400 bps |
| Recovery rate | 60% | 50% | 40% | 25% |
| Asset correlation | 0.15 | 0.20 | 0.30 | 0.45 |

Allow custom scenarios and side-by-side comparisons.

Implement a configurable macroeconomic transmission model.

Where historical macroeconomic and credit observations are insufficient to estimate relationships, use transparent scenario assumptions.

A simplified probability adjustment may use:

\[
PD_{stress}=
\sigma\left(
\operatorname{logit}(PD_{base})+
\beta_1\Delta U+
\beta_2\Delta H+
\beta_3\Delta GDP
\right)
\]

Define all units, coefficient signs and transformations.

Keep assumed transmission coefficients separate from empirically estimated coefficients.

When a scenario changes, recalculate every dependent model.

Highlight which outputs changed and by how much.

---

# 12. Upgrade the Monte Carlo Simulation Studio

This must become one of the flagship interactive experiences.

Support:

- 100 paths
- 1,000 paths
- 10,000 paths
- 50,000 paths
- 100,000 paths where computationally feasible

Implement actual simulation execution using Web Workers or an equivalent architecture appropriate for the existing stack.

Prevent the main interface from freezing.

## Simulation controls

```text
Run
Pause
Resume
Cancel
Restart
Replay
Step Forward
Change Seed
Replay Same Seed
Playback Speed
Full Screen
Export Results
```

Separate live computation from visualization playback.

Never simulate fake computation progress.

## Visualization modes

1. Individual paths.
2. Path density.
3. Percentile fan chart.
4. Terminal value histogram.
5. Convergence chart.
6. Tail loss distribution.
7. Cumulative probability distribution.
8. Selected path investigation.

## Live execution information

Display:

- Requested simulation count.
- Completed simulation count.
- Paths per second.
- Elapsed computation time.
- Random seed.
- Selected model.
- Estimated remaining time when reliable.
- Estimated mean.
- Standard deviation.
- Standard error.
- Selected percentiles.

Render a representative subset of individual paths when necessary.

All completed simulations must contribute to reported statistics.

Clearly disclose the number of calculated, stored and displayed paths.

## Simulation models

Maintain separate implementations for market-price simulation and portfolio credit simulation.

For market-price research implement:

- Geometric Brownian motion.
- Historical bootstrap.
- Block bootstrap.
- Jump diffusion as an optional extension.

For credit portfolio research implement:

- Independent Bernoulli defaults.
- One-factor Gaussian correlated defaults.
- Configurable recovery assumptions.
- Stochastic recovery as an extension.

---

# 13. Implement correlated portfolio default simulation

Use a one-factor Gaussian latent variable model.

\[
X_i=\sqrt{\rho}Z+\sqrt{1-\rho}\epsilon_i
\]

Where:

- \(Z\) is the systematic risk factor.
- \(\epsilon_i\) is independent borrower-specific risk.
- \(\rho\) is asset correlation.

A borrower defaults when:

\[
X_i<\Phi^{-1}(PD_i)
\]

Calculate simulated portfolio losses.

\[
L_s=\sum_{i=1}^{N}
EAD_i\times LGD_i\times D_{i,s}
\]

Report:

- Expected loss.
- Unexpected loss, defined as the standard deviation of the loss distribution.
- Median loss.
- 90th percentile loss.
- 95th percentile loss.
- 99th percentile loss.
- 99.9th percentile loss when supported by sufficient simulations.
- Expected shortfall.
- Probability of exceeding a configurable loss threshold.

Report sampling uncertainty and warn users when tail estimates are poorly supported.

Add a correlation slider.

Allow users to compare identical scenarios with different asset correlation assumptions using common random numbers.

Demonstrate that correlation changes portfolio dependence and loss dispersion while preserving marginal default probabilities under this model.

---

# 14. Build the Structured Finance Deal Builder

Create an editable hypothetical residential mortgage-backed securities structure.

### Default deal

| Tranche | Principal | Coupon |
|---|---:|---:|
| Senior A | $350,000,000 | 4.5% |
| Mezzanine B | $75,000,000 | 6.5% |
| Junior C | $50,000,000 | 9.0% |
| Equity | $25,000,000 | Residual |

Total structure must reconcile to $500 million.

Implement editable:

- Tranche balances.
- Coupon rates.
- Payment priorities.
- Reserve accounts.
- Servicing fees.
- Prepayment assumptions.
- Recovery assumptions.
- Default timing.
- Interest coverage triggers.
- Overcollateralization triggers.

Support adding and removing tranches with automatic reconciliation checks.

Do not assign official KBRA credit ratings or imply that the simulated structure has received an agency rating.

---

# 15. Build the monthly Cash Flow Waterfall

Implement a monthly financial engine.

Calculate:

- Beginning collateral balance.
- Scheduled interest.
- Scheduled principal.
- Prepayments.
- New defaults.
- Recovery collections.
- Servicing costs.
- Available cash.
- Tranche interest.
- Tranche principal.
- Interest shortfalls.
- Reserve account changes.
- Remaining collateral balance.
- Ending tranche balances.

Use consistent annual-to-monthly rate conversions.

For a constant annual conditional default probability:

\[
MDR=1-(1-CDR)^{1/12}
\]

For annual conditional prepayment assumptions:

\[
SMM=1-(1-CPR)^{1/12}
\]

Avoid double-counting defaults, recoveries and prepayments.

Document the order of monthly events.

## Interactive visualization

Create an animated cash flow diagram.

```mermaid
flowchart TD
    A[Mortgage Collections] --> B[Available Cash]
    C[Recoveries] --> B
    B --> D[Servicing Fees]
    D --> E[Senior Interest]
    E --> F[Mezzanine Interest]
    F --> G[Junior Interest]
    G --> H[Senior Principal]
    H --> I[Mezzanine Principal]
    I --> J[Junior Principal]
    J --> K[Equity Residual]
    L[Reserve Account] --> B
```

The diagram should follow the actual configured payment priorities.

Animate the movement of money through each component.

Allow users to:

- Play the monthly schedule.
- Pause.
- Select any month.
- Scrub through the timeline.
- Investigate shortfalls.
- Inspect beginning and ending balances.
- Download the complete payment schedule.

The animation must represent the actual calculated cash flows.

---

# 16. Implement Reverse Stress Testing

Create a research module titled:

## When Does the Capital Structure Break?

Allow the user to select a target outcome.

Examples:

- Equity is fully impaired.
- Junior tranche experiences first principal loss.
- Senior tranche experiences first principal loss.
- Interest coverage falls below the configured threshold.
- Reserve account is depleted.

Calculate the minimum stress required to reach the selected outcome.

Support:

- Default probability.
- Recovery rate.
- Portfolio loss.
- Prepayment rate.
- Default correlation.
- Recovery lag.

Use an appropriate numerical search method.

Verify monotonicity before applying binary search. Use a grid or suitable alternative where the relationship is non-monotonic.

Display:

- Starting assumptions.
- Critical stress point.
- Distance from the current scenario.
- Search methodology.
- Financial interpretation.

---

# 17. Create a dedicated Model Validation Center

This is a mandatory feature.

Implement automated tests using deterministic fixtures.

## Test 001 — Expected loss calculation

```text
EAD = $500,000,000
PD = 3%
LGD = 40%

Expected loss = $6,000,000
```

## Test 002 — Zero defaults

```text
PD = 0%
Expected credit loss = $0
```

## Test 003 — Full default

```text
EAD = $500,000,000
PD = 100%
LGD = 40%

Expected credit loss = $200,000,000
```

## Test 004 — Zero loss given default

```text
LGD = 0%
Expected credit loss = $0
```

## Test 005 — Tranche loss allocation

Use the simplified $500 million capital structure with reverse-sequential principal loss allocation, excluding other sources of credit protection.

Expected results in millions of dollars.

| Total loss | Equity | Junior | Mezzanine | Senior |
|---:|---:|---:|---:|---:|
| 10 | 10 | 0 | 0 | 0 |
| 25 | 25 | 0 | 0 | 0 |
| 50 | 25 | 25 | 0 | 0 |
| 75 | 25 | 50 | 0 | 0 |
| 100 | 25 | 50 | 25 | 0 |
| 150 | 25 | 50 | 75 | 0 |
| 175 | 25 | 50 | 75 | 25 |
| 500 | 25 | 50 | 75 | 350 |

## Test 006 — Classification metrics

```text
TP = 3
TN = 452
FP = 4
FN = 43

Expected accuracy = 90.64% approximately
Expected precision = 42.86% approximately
Expected recall = 6.52% approximately
Expected F1 = 0.1132 approximately
Expected decision cost = 219
```

## Test 007 — Reproducibility

Identical data, model configuration, implementation version and random seed must generate identical simulation outputs within documented numerical tolerances.

## Test 008 — Cash flow conservation

For every month verify:

```text
Beginning available cash
+ Incoming collections
+ Recoveries
+ Reserve withdrawals
=
Fees
+ Interest distributions
+ Principal distributions
+ Reserve deposits
+ Residual distributions
+ Ending available cash
```

## Test 009 — Financial boundaries

Verify:

- Probabilities remain between 0 and 1.
- Negative tranche balances cannot occur.
- Allocated principal losses never exceed available tranche principal.
- Principal distributions do not exceed outstanding balances.
- Recoveries cannot exceed the eligible defaulted balance.
- Invalid configurations produce clear errors.

## Test 010 — Simulation convergence

Compare simulated expected loss against the analytical expected loss.

Calculate a Monte Carlo standard error.

Use a statistically justified tolerance and fixed seeds for reproducible automated testing.

## Test 011 — Data leakage

Verify that:

- Future information does not enter model inputs.
- Evaluation observations are excluded from model fitting.
- Threshold selection does not access the final test dataset.
- Preprocessing uses training observations only.

## Test 012 — Economic scenario propagation

Modify an economic assumption.

Verify that dependent calculations update appropriately and that unrelated assumptions remain unchanged.

## Test 013 — Default correlation

Verify that:

- Zero correlation produces independent defaults under the specified model.
- Positive correlation produces systematic dependence.
- Marginal default probabilities remain consistent within simulation uncertainty.

## Test 014 — Browser and Python parity

Where equivalent calculations exist in JavaScript and Python, compare them using shared deterministic fixtures.

Record any differences and establish documented numerical tolerances.

---

# 18. Create an Experiment Tracker

Allow the user to save and compare experiments.

Start with the following predefined research investigations.

| ID | Experiment |
|---|---|
| EXP-001 | Original credit model baseline |
| EXP-002 | Classification threshold optimization |
| EXP-003 | Logistic regression versus decision tree |
| EXP-004 | Logistic regression versus random forest |
| EXP-005 | Economic recession transmission |
| EXP-006 | Independent versus correlated defaults |
| EXP-007 | Recovery rate sensitivity |
| EXP-008 | Recovery lag sensitivity |
| EXP-009 | Monte Carlo convergence |
| EXP-010 | Reverse stress testing |
| EXP-011 | Tranche impairment comparison |
| EXP-012 | Model robustness and limitations |

Store:

```text
experiment_id
experiment_name
research_question
hypothesis
dataset_version
model_version
parameters
random_seed
execution_timestamp
runtime
calculated_results
validation_results
analyst_notes
limitations
conclusion
```

Use IndexedDB or appropriate local storage for GitHub Pages compatibility.

Support JSON import and export.

Do not fabricate experiment completion dates or claim an experiment has been conducted until it has actually executed.

---

# 19. Build an independent Model Reviewer

Implement a transparent, rule-based analytical review engine first.

The default experience must work without external AI credentials.

Detect:

- High accuracy combined with poor recall.
- Severe class imbalance.
- Missing calibration evaluation.
- Potential data leakage.
- Insufficient sample size.
- Poorly supported extreme percentiles.
- Large differences between training and evaluation performance.
- Excessively sensitive assumptions.
- Cash flow reconciliation failures.
- Synthetic data limitations.

Every finding should include:

- Severity.
- Supporting numerical evidence.
- Explanation.
- Recommended investigation.
- Analyst response.
- Resolution status.

Add optional AI integration only if it can be implemented securely without exposing credentials.

Clearly distinguish deterministic analytical checks from AI-generated commentary.

---

# 20. Build the research report generator

Generate a professional PDF research report using calculated results from the active research session.

### Report title

**Economic Stress Transmission in Residential Mortgage Portfolios**

**Prepared by Aditya Kanth Manne**  
Independent Quantitative Research Project

### Report sections

1. Executive summary.
2. Research objectives.
3. Research hypotheses.
4. Dataset description.
5. Data quality assessment.
6. Feature engineering.
7. Mathematical methodology.
8. Credit model results.
9. Model comparison.
10. Macroeconomic stress scenarios.
11. Monte Carlo simulation.
12. Portfolio loss analysis.
13. Structured finance waterfall.
14. Reverse stress testing.
15. Sensitivity analysis.
16. Model validation.
17. Research limitations.
18. Conclusions.
19. Reproduction instructions.
20. Technical appendix.

Every financial result, chart and conclusion must correspond to the active research run.

Support PDF, CSV and JSON exports.

Include an independent research disclaimer stating that the project is unaffiliated with KBRA and does not constitute an official rating or investment recommendation.

---

# 21. UI/UX design requirements

The visual identity should communicate precision, simplicity and financial professionalism.

## Design system

| Component | Specification |
|---|---|
| Background | `#F5F5F7` |
| Primary surface | `#FFFFFF` |
| Primary text | `#1D1D1F` |
| Secondary text | `#66666B` |
| Primary accent | `#0066CC` |
| Positive | `#167447` |
| Warning | `#945600` |
| Negative | `#C62828` |
| Border | `#D8D8DE` |
| Typography | System UI, SF Pro where available, Inter fallback |
| Corner radius | 14–20px |
| Spacing system | 8px grid |
| Animation duration | 150–300ms for standard transitions |

### Layout

- Persistent collapsible sidebar.
- Maximum use of available screen space.
- Large primary research visualization.
- Right-side calculation inspector.
- Sticky research session toolbar.
- Minimal visual clutter.
- Consistent chart formatting.
- Light and dark themes.
- Responsive desktop, tablet and mobile support.
- Accessible keyboard controls.
- Reduced-motion support.
- Accessible chart summaries.

Avoid excessive gradients, decorative glass effects, unnecessary icons and large empty marketing sections.

Every interactive financial metric should provide an option to inspect its calculation.

---

# 22. Create an author-driven research narrative

Write the research interface from the perspective of an independent researcher presenting their own work.

Use first-person language where appropriate.

Examples:

> I developed this research framework to investigate how changes in borrower characteristics and economic conditions propagate through a mortgage portfolio.

> I selected logistic regression as the initial benchmark because its coefficients provide an interpretable relationship between borrower characteristics and estimated credit risk.

> I evaluated alternative classification thresholds to investigate the trade-off between missed delinquency events and unnecessary manual reviews.

> I tested the sensitivity of portfolio loss estimates to default correlation, recovery assumptions and macroeconomic stress.

Only use past-tense claims for work that has actually been implemented and executed.

Do not invent personal experiences, historical research activity, employer affiliations, professional credentials or model performance.

Include a methodology and development transparency section identifying the use of AI-assisted programming and explaining how the results were independently verified.

---

# 23. Performance and deployment requirements

Maintain compatibility with GitHub Pages.

Prefer:

- Browser-compatible calculations.
- Web Workers for expensive simulations.
- Typed arrays for numerical processing.
- Canvas or WebGL for large path visualizations.
- Precomputed research artifacts generated by Python where appropriate.
- GitHub Actions for reproducible calculations and automated testing.
- Local persistence for experiments.
- Static hosting without mandatory paid infrastructure.

Do not expose credentials in frontend code.

For models that cannot be trained interactively within the static browser architecture, use reproducible offline training and clearly identify when a model is pretrained.

Do not display a training animation when loading existing results.

Benchmark:

- Initial page load.
- 10,000-path simulation.
- 50,000-path simulation.
- Model fitting.
- Scenario recalculation.
- Report generation.
- Memory consumption.
- Interface responsiveness during simulation.

Record actual measurements and testing conditions.

---

# 24. Required repository documentation

Create or update the following files, adapting paths to the existing repository structure.

```text
README.md
docs/
    research_methodology.md
    research_hypotheses.md
    mathematical_models.md
    data_dictionary.md
    data_sources.md
    model_validation.md
    model_limitations.md
    experiment_results.md
    financial_assumptions.md
    reproducibility.md
    ai_assisted_development.md
    architecture.md
    performance_benchmarks.md
    interview_walkthrough.md

tests/
    credit_risk/
    monte_carlo/
    portfolio_loss/
    waterfall/
    stress_testing/
    data_quality/
    integration/
    browser/

research/
    experiments/
    datasets/
    model_cards/
    reports/
```

Use the existing project structure where appropriate instead of creating duplicate implementations.

---

# 25. Implementation order

Complete the following milestones sequentially.

| Milestone | Deliverable |
|---|---|
| M01 | Repository audit and baseline tests |
| M02 | Shared research state and calculation architecture |
| M03 | Synthetic and historical data integration |
| M04 | Credit models and threshold investigation |
| M05 | Economic scenario transmission |
| M06 | Monte Carlo and correlated portfolio simulation |
| M07 | Structured finance waterfall and reverse stress testing |
| M08 | Independent validation center |
| M09 | Experiment tracking and analytical reviewer |
| M10 | Complete UI redesign and presentation mode |
| M11 | Research report generation |
| M12 | End-to-end testing, documentation and deployment preparation |

After each milestone:

1. Run relevant automated tests.
2. Resolve failures.
3. Verify numerical correctness.
4. Verify the browser experience where applicable.
5. Document completed work.
6. Create a descriptive commit on the development branch.
7. Continue to the next milestone.

Do not repeatedly request approval for routine implementation decisions.

---

# 26. Definition of done

The project is complete only when I can perform the following demonstration.

- [ ] Open the website and immediately understand the research question.
- [ ] Launch the $500 million mortgage portfolio investigation.
- [ ] Inspect individual loans and dataset quality.
- [ ] Fit or load documented credit risk models.
- [ ] Compare model performance.
- [ ] Investigate the original poor recall result.
- [ ] Optimize the classification threshold.
- [ ] Change unemployment and housing price assumptions.
- [ ] Observe dependent credit estimates update.
- [ ] Run 10,000 correlated portfolio simulations.
- [ ] Inspect individual simulated outcomes.
- [ ] Observe simulation convergence.
- [ ] Compare baseline and stressed loss distributions.
- [ ] Execute the monthly payment waterfall.
- [ ] Observe tranche-level loss allocation.
- [ ] Calculate the senior tranche impairment threshold.
- [ ] Run independent validation checks.
- [ ] Investigate failed or warning-level tests.
- [ ] Save and reproduce the experiment.
- [ ] Generate a professional research report.
- [ ] Export underlying numerical results.
- [ ] Review the mathematical methodology.
- [ ] Access the relevant source code.
- [ ] Complete the experience without requiring an API key or paid account.

At completion, provide me with:

- Summary of implemented features.
- Files created or modified.
- Mathematical models implemented.
- Actual automated test results.
- Actual performance benchmarks.
- Screenshots of the major workflows.
- Remaining limitations.
- Deployment instructions.
- A three-minute interview demonstration script.
- A list of technical questions I should be able to answer about my implementation.

**Do not claim completion for unimplemented or unverified functionality.**

---

# END OF CODEX INSTRUCTIONS

---

## My recommendation to you, Aditya

Give Codex the complete instructions above as the master specification. Have it save the specification in the repository as `RESEARCH_MASTER_PLAN.md` so that subsequent development sessions retain the same objectives.

Your final project should allow you to demonstrate five distinct professional competencies.

| Competency | Your demonstration |
|---|---|
| Data Engineer | Automated ingestion, transformations and data quality |
| Data Scientist | Predictive modeling and statistical evaluation |
| Quantitative Researcher | Hypothesis testing, simulation and uncertainty |
| Structured Finance Analyst | Cash flow modeling and tranche impairment |
| AI Researcher | Evaluation of AI-assisted development and model limitations |

**The most important part of this project is that you understand every calculation Codex implements.** When the implementation is complete, we should go through each model individually, derive its mathematics, examine its code and prepare you to defend every major design decision in a quantitative interview.