# Mortgage data dictionary

The local CSV importer requires 300–20,000 unique loans and the following headers. Use ISO dates, USD amounts, decimal interest rates, percentage points for LTV and DTI, and integer months for terms and age.

| Fields | Meaning |
|---|---|
| loan_id | Unique loan identifier, one observation per loan |
| origination_date, observation_date | Origination and feature snapshot dates |
| outcome_end | End of observed outcome window, at least 12 months after observation |
| original_balance, current_balance, property_value | USD |
| interest_rate | Annual decimal coupon |
| original_term, remaining_term, loan_age | Months |
| credit_score | Borrower credit score |
| loan_to_value, debt_to_income | Percentage points |
| property_type, occupancy_type, geographic_region, employment_status | Descriptive categories |
| delinquency_status | Status at observation |
| default_flag | 1 for default within 12 months, otherwise 0 |
| default_date | Required for a default, within the observation window |
| recovery_amount, recovery_date | Observed USD recovery and date, or blank date |
| prepayment_flag | 1 for prepayment, otherwise 0 |

Numeric fields must be supplied. A default and prepayment cannot both be flagged. Prepayments are treated as nondefaults when the supplied outcome window meets the importer requirement. Verify censoring and competing risks before using historical data. Loan identifiers must be unique. The importer rejects invalid rows and purges overlapping training and validation outcome windows at chronological boundaries.

Only LTV, DTI, credit score, loan age and interest rate enter the fitted models. Outcome fields are excluded. Portfolio balances and the separate historical card benchmark have different provenance.
