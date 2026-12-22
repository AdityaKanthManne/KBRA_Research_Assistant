# Research hypotheses

The Research tab evaluates the propositions against active outputs. These are research questions and conditional model demonstrations. Conclusions depend on the data and assumptions.

| ID | Proposition | Evidence |
|---|---|---|
| H01 | Higher LTV is associated with higher default | Standardized logistic coefficient and approximate interval |
| H02 | Higher DTI is associated with higher default | Standardized logistic coefficient and approximate interval |
| H03 | Lower credit score is associated with higher default | Standardized logistic coefficient and approximate interval |
| H04 | Deteriorating employment increases default | Requires dated empirical mortgage and macro data |
| H05 | Higher correlation increases extreme loss | Correlation-only simulation p99 comparison |
| H06 | Lower recovery increases expected loss | Fixed-exposure and fixed-PD calculation |
| H07 | Recovery delays reduce early liquidity | First six months of recovery cash in validation check 015 |
| H08 | Nonlinear models may improve prediction | Validation-selected nonlinear model and paired test log-loss difference |
| H09 | Cost-sensitive thresholds may reduce decision cost | Validation-selected threshold evaluated on the test set |
| H10 | Subordination protects senior principal | Static allocation immediately below and above attachment |

For H01–H03 the null is a zero coefficient. Approximate intervals omit selection uncertainty and are not evidence of causation. H04 remains unevaluated without a joined historical dataset. H05–H07 and H10 are model-conditional. H08 and H09 can fail to improve on the benchmark.
