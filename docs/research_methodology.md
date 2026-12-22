# Economic Stress Transmission in Residential Mortgage Portfolios

Prepared by Aditya Kanth Manne as an independent quantitative research project.

The research question is how economic conditions affect borrower default probabilities, portfolio losses and structured finance resilience. The workflow generates or imports loans, checks data quality, fits models, selects thresholds on validation data, applies an assumed macro shock, simulates correlated losses and projects monthly deal cash flows. Review the results and limitations before exporting a report.

The target is a default event within 12 months of observation. This differs from 90-day delinquency and from next-month credit-card default. Synthetic data are designed for demonstration and cannot establish real mortgage performance. Imported data require documented outcome definitions and appropriate observation windows.

The default synthetic portfolio is separate from a 10,000-loan synthetic training cohort split 60/20/20. Historical imports use purged chronological splits. The final test set is reserved for evaluation. The simulation calibrates portfolio mean PD to the configured annual assumption before applying scenario shifts. This calibration is a scenario assumption even when the training data are historical.
