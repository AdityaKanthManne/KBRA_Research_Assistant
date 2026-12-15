# Credit Research Workbench

**Quantitative research with transparent assumptions.**

Built by Aditya Kanth Manne as an independent portfolio project for the KBRA 2027 Summer Intern – Quantitative Modeling role in New York.

## Problem and solution

Credit researchers need more than a model output. They need a chain from a source observation to assumptions, validation, a result, and a documented limitation. This workbench makes that chain inspectable in one local application.

Target users: credit analysts, quantitative researchers, financial modelers, and hiring managers evaluating research engineering judgment.

## Implemented research loop

1. Select a fictional demo company or explicitly query live SEC facts. Inspect metric provenance and availability dates.
2. Run a naive or regularized return forecast against identical chronological holdout targets.
3. Simulate geometric Brownian motion under stated annual assumptions and fixed seed.
4. Train a synthetic-loan logistic delinquency model and inspect calibration, AUC, Brier score and cohort event rates.
5. Enter default assumptions separately. Explore expected losses and two-dimensional stress sensitivity.
6. Save immutable research runs, compare results, duplicate configurations and download exact input snapshots.
7. Generate actual stored-result PDF and HTML research notes.

## Connection to public KBRA materials

KBRA's [company overview](https://www.kbra.com/company/overview) emphasizes excellence, integrity, transparency and informed investment decisions. Its [published values](https://www.kbra.com/company/corporate-social-responsibility) are integrity, innovation and collaboration. This project interprets those themes through explicit sources, interactive numerical models, reproducible runs and exportable reports. This interpretation is our Research Design Vision, not an official KBRA corporate vision.

The [original internship posting](https://job-boards.greenhouse.io/krollbondratingagency/jobs/8974231002), accessible on December 15, 2026, describes quantitative model development, statistical regression, simulations, research and analytical tooling.

## Research safeguards

Synthetic results are labeled. Time ordering and label-window purging are explicit. Training-only preprocessing avoids test contamination. Event probabilities do not populate default probabilities. Undefined ratios remain undefined. Raw inputs are hashed and preserved. Reports use stored results instead of invented metrics. No official ratings are produced.

## Five-minute demonstration

- 0:00 Overview: explain the four questions every analysis must answer.
- 0:35 Companies: open the annual revenue source inspector.
- 1:10 Forecast Lab: run ridge; compare MAE against naive; show holdout residuals.
- 2:00 Credit Lab: train; inspect calibration and censored cohorts.
- 3:10 Stress Studio: vary PD and LGD, inspect a heatmap cell, save a scenario.
- 4:00 Generate a report; open the PDF and show the snapshot hash.
- 4:40 Pitch: explain independent status, limits and professional extensions.

Future work: permitted real-loan ingestion, walk-forward validation, durable observation warehouse, robust deployment controls, factor backtests and structured cash flows. No deployment has been published.

Independent portfolio research prototype. No affiliation with or endorsement by KBRA is implied.
