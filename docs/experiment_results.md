# Experiment results

The Experiments tab saves actual completed simulation outputs and configuration in browser storage. The predefined investigation names are labels for analyst-led runs. Selecting a name alone does not execute its investigation. Export JSON to retain a portable record.

The checked-in browser benchmark is a performance measurement, not a financial research conclusion. For financial findings, run the relevant comparison, record notes and save the resulting experiment. Imported data require the original matching file for replay.

## Recorded example

The checked-in [severe recession experiment](../research/experiments/exp-005-severe-example.json) was executed on the synthetic portfolio with logistic PD, seed 42 and 10,000 draws. The sample mean loss was $6.03M at baseline and $50.30M under the assumed severe scenario. The corresponding p99 estimates were $24.62M and $161.32M. These are conditional simulation results, with a warning about p99.9 tail support.

The [example PDF](../research/reports/mortgage-research-example.pdf) contains the active run and projected waterfall. No analyst conclusion was entered in this example.

The original synthetic delinquency baseline was also rerun. At threshold 0.50 it produced TP 3, TN 452, FP 4 and FN 43, matching the supplied reference. At costs 5 and 1 the decision cost is 219 units. These units carry no implied financial profitability.
