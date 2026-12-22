# Model validation

Run the independent checks in the Validation tab after fitting and simulation. Run the monthly projection first to evaluate cash conservation. The checks cover expected loss boundaries, shared allocation and classification fixtures, seed replay, probability bounds, convergence, split IDs, training-only scaling, scenario propagation, dependence and recovery timing.

Deterministic fixtures in research/datasets/credit-fixtures.json are also checked by Python tests. Currency tolerance is one cent for tranche allocation and cash reconciliation. Simulation convergence uses 4.5 estimated standard errors as a screening threshold. Random streams in different languages are not pathwise identical.

The reviewer reports findings and recommended investigations. A passing check establishes only its stated condition. Synthetic holdouts and numerical checks cannot establish predictive validity on real mortgage portfolios.
