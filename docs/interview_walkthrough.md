# Three-minute interview walkthrough

1. **0:00–0:30** Open Overview and state the research question. Launch the hypothetical $500M portfolio and identify the 12-month default target.
2. **0:30–1:00** Open Data and Modeling. Inspect a loan, compare held-out metrics and explain training-only scaling and validation-selected thresholds.
3. **1:00–1:40** Open Simulation. Change unemployment or housing and inspect expected loss and p99. Switch to correlation-only comparison and explain common random numbers.
4. **1:40–2:20** Open Structured finance. Project the monthly waterfall, inspect senior attachment and run a reverse stress search.
5. **2:20–2:45** Run independent checks. Explain the distinction between numerical validation and empirical validation.
6. **2:45–3:00** Save the experiment and download the report. State the synthetic-data and macro-assumption limitations.

## Technical questions

- Why does correlation affect tail losses while preserving marginal PD?
- How does a logistic coefficient change under standardization?
- Why can accuracy conceal poor recall?
- How do chronological purging and validation thresholds prevent leakage?
- What does Monte Carlo standard error measure?
- How do recovery lag and static attachment differ?
- Which assumptions would need empirical calibration for real credit use?
