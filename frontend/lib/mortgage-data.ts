/** Synthetic 12-month mortgage research cohort. All amounts are in USD. */
export const DATA_VERSION = "synthetic-mortgage-v1";
export const MODEL_VERSION = "credit-transmission-v1";
export const FEATURES = [
  "loan_to_value",
  "debt_to_income",
  "credit_score",
  "loan_age",
  "interest_rate",
] as const;
export type MortgageFeature = (typeof FEATURES)[number];
export type MortgageLoan = Record<MortgageFeature, number> & {
  loan_id: string;
  origination_date: string;
  observation_date: string;
  original_balance: number;
  current_balance: number;
  interest_rate: number;
  original_term: number;
  remaining_term: number;
  property_value: number;
  property_type: string;
  occupancy_type: string;
  geographic_region: string;
  employment_status: string;
  delinquency_status: string;
  default_flag: number;
  default_date: string | null;
  recovery_amount: number;
  recovery_date: string | null;
  prepayment_flag: number;
};
export type MortgageConfig = {
  balance: number;
  count: number;
  seed: number;
  rate: number;
  remaining: number;
  pd: number;
  recovery: number;
  lag: number;
  prepay: number;
};
export const DEFAULT_MORTGAGE: MortgageConfig = {
  balance: 500000000,
  count: 2500,
  seed: 42,
  rate: 0.065,
  remaining: 240,
  pd: 0.03,
  recovery: 0.6,
  lag: 6,
  prepay: 0.08,
};
export function randomStream(seed: number) {
  let s = seed >>> 0;
  const uniform = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) + 0.5) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    const r = Math.sqrt(-2 * Math.log(uniform())),
      a = 2 * Math.PI * uniform();
    spare = r * Math.sin(a);
    return r * Math.cos(a);
  };
  return { uniform, normal };
}
export const sigmoid = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
function addMonths(date: string, months: number) {
  const d = new Date(date + "T00:00:00Z");
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}
export function amortizationFactor(
  rate: number,
  original: number,
  remaining: number,
) {
  const r = rate / 12;
  if (r === 0) return remaining / original;
  return (
    -Math.expm1(-remaining * Math.log1p(r)) /
    -Math.expm1(-original * Math.log1p(r))
  );
}
export function generateMortgage(
  c: MortgageConfig = DEFAULT_MORTGAGE,
): MortgageLoan[] {
  if (
    !Object.values(c).every(Number.isFinite) ||
    !Number.isInteger(c.count) ||
    c.count < 10 ||
    c.count > 20000 ||
    !Number.isInteger(c.seed) ||
    c.seed < 0 ||
    c.seed > 4294967295 ||
    c.balance < c.count / 100 ||
    c.balance > 1e10 ||
    c.rate < 0 ||
    c.rate > 0.3 ||
    !Number.isInteger(c.remaining) ||
    c.remaining < 12 ||
    c.remaining > 360 ||
    c.pd < 0 ||
    c.pd > 1 ||
    c.recovery < 0 ||
    c.recovery > 1 ||
    c.prepay < 0 ||
    c.prepay > 1 ||
    !Number.isInteger(c.lag) ||
    c.lag < 0 ||
    c.lag > 60
  )
    throw new Error("Invalid mortgage portfolio assumptions.");
  const { uniform, normal } = randomStream(c.seed);
  const weights = Array.from({ length: c.count }, () =>
    Math.exp(0.35 * normal()),
  );
  const total = weights.reduce((a, b) => a + b, 0),
    cents = Math.round(c.balance * 100);
  const raw = weights.map((w) => (w / total) * cents);
  const allocated = raw.map(Math.floor);
  // Largest remainders reconcile exactly at cent precision.
  const remainder = cents - allocated.reduce((a, b) => a + b, 0);
  const order = raw
    .map((v, i) => ({ i, f: v - allocated[i] }))
    .sort((a, b) => b.f - a.f || a.i - b.i);
  for (let i = 0; i < remainder; i++) allocated[order[i].i]++;
  const regions = ["Northeast", "Midwest", "South", "West"];
  const loans = allocated.map((v, i) => {
    const score = Math.round(clamp(720 + 52 * normal(), 520, 830));
    const ltv = +clamp(
      76 + (720 - score) * 0.09 + 11 * normal(),
      35,
      115,
    ).toFixed(2);
    const dti = +clamp(
      32 + (720 - score) * 0.045 + 7 * normal(),
      8,
      65,
    ).toFixed(2);
    const age = Math.round(clamp(360 - c.remaining + normal() * 18, 0, 348));
    const remaining = 360 - age,
      rate = +clamp(c.rate + normal() * 0.004, 0.001, 0.3).toFixed(5);
    const current = v / 100,
      original = +(current / amortizationFactor(rate, 360, remaining)).toFixed(
        2,
      );
    const observation = "2025-12-31";
    const region = regions[Math.min(3, Math.floor(uniform() * 4))];
    const employed = uniform() > 0.07;
    const status = uniform() < Math.max(0.005, (740 - score) / 1400) ? 30 : 0;
    return {
      loan_id: "M" + c.seed + "-" + String(i + 1).padStart(6, "0"),
      origination_date: addMonths(observation, -age),
      observation_date: observation,
      original_balance: original,
      current_balance: current,
      interest_rate: rate,
      original_term: 360,
      remaining_term: remaining,
      loan_age: age,
      credit_score: score,
      loan_to_value: ltv,
      debt_to_income: dti,
      property_value: +(current / (ltv / 100)).toFixed(2),
      property_type: uniform() < 0.75 ? "Single-family" : "Condo",
      occupancy_type: uniform() < 0.85 ? "Owner occupied" : "Investment",
      geographic_region: region,
      employment_status: employed ? "Employed" : "Unemployed",
      delinquency_status: status ? "30 days" : "Current",
      default_flag: 0,
      default_date: null as string | null,
      recovery_amount: 0,
      recovery_date: null as string | null,
      prepayment_flag: 0,
    };
  });
  const score = (l: MortgageLoan) =>
    0.035 * (l.loan_to_value - 75) +
    0.035 * (l.debt_to_income - 32) -
    0.018 * (l.credit_score - 720) +
    0.2 * (l.employment_status === "Unemployed" ? 1 : 0) +
    0.35 * (l.delinquency_status !== "Current" ? 1 : 0);
  let lo = -40,
    hi = 40;
  for (let k = 0; k < 80; k++) {
    const m = (lo + hi) / 2,
      mean =
        loans.reduce((s, l) => s + sigmoid(m + score(l)), 0) / loans.length;
    if (mean < c.pd) lo = m;
    else hi = m;
  }
  const intercept = (lo + hi) / 2;
  for (const l of loans) {
    const p = c.pd === 0 ? 0 : c.pd === 1 ? 1 : sigmoid(intercept + score(l));
    const u = uniform();
    if (u < p) {
      l.default_flag = 1;
      l.default_date = addMonths(
        l.observation_date,
        1 + Math.floor(uniform() * 12),
      );
      l.recovery_amount = +(l.current_balance * c.recovery).toFixed(2);
      l.recovery_date = addMonths(l.default_date, c.lag);
    } else if (uniform() < c.prepay) {
      l.prepayment_flag = 1;
    }
  }
  return loans;
}
export function inspectMortgage(
  loans: MortgageLoan[],
  expectedBalance: number,
) {
  const ids = new Set(loans.map((l) => l.loan_id));
  const missing = loans.reduce(
    (s, l) =>
      s + Object.values(l).filter((v) => v === undefined || v === "").length,
    0,
  );
  const invalid = loans.filter(
    (l) =>
      l.current_balance <= 0 ||
      l.loan_to_value <= 0 ||
      l.remaining_term <= 0 ||
      (l.default_flag &&
        (!l.default_date || l.default_date <= l.observation_date)) ||
      (l.prepayment_flag && l.default_flag),
  ).length;
  const cents = loans.reduce(
    (s, l) => s + Math.round(l.current_balance * 100),
    0,
  );
  const outliers = loans.filter(
    (l) =>
      l.loan_to_value > 100 || l.debt_to_income > 50 || l.credit_score < 600,
  ).length;
  return {
    count: loans.length,
    features: FEATURES.length,
    duplicates: loans.length - ids.size,
    missing,
    invalid,
    balance: cents / 100,
    reconciles: cents === Math.round(expectedBalance * 100),
    outliers,
    defaults: loans.reduce((s, l) => s + l.default_flag, 0),
  };
}
export const loanFeatures = (l: MortgageLoan) => FEATURES.map((k) => l[k]);
export const MORTGAGE_LINEAGE = [
  "Loan balances use lognormal weights and largest-remainder cent allocation to reconcile to the portfolio total.",
  "Original balances are derived from fixed-rate amortization; property values reconcile to current LTV.",
  "Credit score, LTV and DTI are correlated through explicit synthetic relationships, not estimated from borrowers.",
  "A logistic score is intercept-calibrated to the configured mean default probability. Default labels use independent seeded draws over the following 12 months.",
  "Recovery amounts and dates are generated after default and excluded from model features. Prepayment is a competing synthetic event.",
];
