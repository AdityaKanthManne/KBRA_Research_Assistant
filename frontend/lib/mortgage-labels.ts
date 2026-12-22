const labels: Record<string, string> = {
  loan_to_value: "Loan-to-value ratio (LTV)",
  debt_to_income: "Debt-to-income ratio (DTI)",
  credit_score: "Credit score",
  loan_age: "Loan age (months)",
  interest_rate: "Annual interest rate",
  current_balance: "Current balance",
  geographic_region: "Geographic region",
  default_flag: "Default indicator",
  delinquency_status: "Delinquency status",
};
export const mortgageLabel = (key: string) =>
  labels[key] || key.replaceAll("_", " ");
