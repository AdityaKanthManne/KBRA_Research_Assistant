# Known limitations and remaining work

- Demo data are synthetic. Neither model metrics nor financial ratios establish real issuer or borrower risk, investment returns, or default likelihood.
- Delinquency is not contractual default. All default-loss probabilities are separately assumed.
- Chronological holdout is a single fixed split, not a completed walk-forward validation program. No parameter tuning on the holdout is automated.
- Prepayment censoring can bias the model. No competing risks or survival estimator is implemented.
- SEC normalization covers common US-GAAP concepts with incomplete issuer coverage. Aggregate debt, custom concepts, currencies, matching duration refinements, and comparative restatement policies need issuer review.
- Live company and macro observations are not persisted into a normalized warehouse. Immutable run snapshots preserve exact model inputs; live provider caches are in-memory. Forecast/credit execution currently uses synthetic datasets only.
- Live adapters are implemented and contract-tested; authenticated live market/FRED calls have not been validated with credentials. SEC contact identity is required. External availability is not guaranteed.
- Market adapter returns unadjusted prices. Do not use it for total-return strategy backtests.
- FRED data are current vintage with no historical publication-date guarantee.
- Synchronous process-local request limits are for local demos. Authentication, multiuser ownership, shared jobs and budgets, network controls, backups, and production deployment are outstanding.
- SQLite migration versioning is minimal; the normalized observation schema in the long-term brief is not implemented.
- PDF and HTML share stored numerical content but have distinct renderers and layout; PDF uses ReportLab for portable key-free generation.
- Alpha Lab, factor construction, backtests, structured-finance waterfalls, gradient boosting, and optional LLM commentary are deferred. There are no inert navigation entries for these modules.
- No KBRA rating, endorsement, employment relationship or proprietary methodology is implied.
