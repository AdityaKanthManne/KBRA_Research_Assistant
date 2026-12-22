import { FEATURES, type MortgageLoan } from "./mortgage-data";
// Local-only import. The outcome_end column is required to purge overlapping labels.
export function parseMortgageCsv(text: string): MortgageLoan[] {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && c === ",") {
      row.push(cell);
      cell = "";
    } else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw new Error("Unclosed CSV quote.");
  row.push(cell);
  if (row.some(Boolean)) rows.push(row);
  const header =
    rows.shift()?.map((v) => v.trim().replace(/^\uFEFF/, "")) || [];
  const required = [
    "loan_id",
    "origination_date",
    "observation_date",
    "outcome_end",
    "original_balance",
    "current_balance",
    "interest_rate",
    "original_term",
    "remaining_term",
    "loan_age",
    "credit_score",
    "loan_to_value",
    "debt_to_income",
    "property_value",
    "property_type",
    "occupancy_type",
    "geographic_region",
    "employment_status",
    "delinquency_status",
    "default_flag",
    "default_date",
    "recovery_amount",
    "recovery_date",
    "prepayment_flag",
  ];
  if (required.some((k) => !header.includes(k)))
    throw new Error(
      "CSV is missing required columns. See the data dictionary.",
    );
  if (rows.length < 300 || rows.length > 20000)
    throw new Error("Import 300–20,000 unique loans.");
  const numeric = new Set([
    "original_balance",
    "current_balance",
    "interest_rate",
    "original_term",
    "remaining_term",
    "loan_age",
    "credit_score",
    "loan_to_value",
    "debt_to_income",
    "property_value",
    "default_flag",
    "recovery_amount",
    "prepayment_flag",
  ]);
  const ids = new Set<string>();
  return rows.map((r, i) => {
    const obj: Record<string, unknown> = {};
    for (const k of required) {
      const v = (r[header.indexOf(k)] || "").trim();
      obj[k] = numeric.has(k) ? (v === "" ? NaN : Number(v)) : v || null;
    }
    const l = obj as unknown as MortgageLoan & { outcome_end: string };
    const date = (v: unknown) =>
      typeof v === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      Number.isFinite(Date.parse(v));
    if (
      !l.loan_id ||
      ids.has(l.loan_id) ||
      !date(l.origination_date) ||
      !date(l.observation_date) ||
      !date(l.outcome_end) ||
      l.origination_date > l.observation_date ||
      l.outcome_end <= l.observation_date ||
      Date.parse(l.outcome_end) <
        (() => {
          const d = new Date(l.observation_date + "T00:00:00Z");
          d.setUTCFullYear(d.getUTCFullYear() + 1);
          return d.getTime();
        })() ||
      [...numeric].some((k) => !Number.isFinite(obj[k])) ||
      l.current_balance <= 0 ||
      l.property_value <= 0 ||
      l.remaining_term < 1 ||
      l.interest_rate < 0 ||
      l.interest_rate > 1 ||
      l.recovery_amount < 0 ||
      l.loan_to_value <= 0 ||
      ![0, 1].includes(l.default_flag) ||
      ![0, 1].includes(l.prepayment_flag) ||
      (l.default_flag && l.prepayment_flag) ||
      (l.default_flag &&
        (!date(l.default_date) ||
          l.default_date! <= l.observation_date ||
          l.default_date! > l.outcome_end ||
          Date.parse(l.default_date!) >
            (() => {
              const d = new Date(l.observation_date + "T00:00:00Z");
              d.setUTCFullYear(d.getUTCFullYear() + 1);
              return d.getTime();
            })()))
    )
      throw new Error("Invalid or duplicate loan at CSV row " + (i + 2));
    ids.add(l.loan_id);
    if (FEATURES.some((k) => !Number.isFinite(l[k])))
      throw new Error("Invalid model feature.");
    return l;
  });
}
export function splitHistoricalMortgage(loans: MortgageLoan[]) {
  const sorted = [...loans].sort(
    (a, b) =>
      a.observation_date.localeCompare(b.observation_date) ||
      a.loan_id.localeCompare(b.loan_id),
  );
  const b1 = sorted[Math.floor(sorted.length * 0.6)].observation_date,
    b2 = sorted[Math.floor(sorted.length * 0.8)].observation_date;
  const end = (l: MortgageLoan) =>
    (l as MortgageLoan & { outcome_end: string }).outcome_end;
  const train = sorted.filter((l) => l.observation_date < b1 && end(l) < b1);
  const validation = sorted.filter(
    (l) => l.observation_date >= b1 && l.observation_date < b2 && end(l) < b2,
  );
  const test = sorted.filter((l) => l.observation_date >= b2);
  if (
    train.length < 100 ||
    validation.length < 20 ||
    test.length < 20 ||
    train.every((l) => l.default_flag === 0) ||
    train.every((l) => l.default_flag === 1)
  )
    throw new Error(
      "Insufficient purged chronological cohorts. Supply multiple observation periods and both training classes.",
    );
  return {
    train,
    validation,
    test,
    excluded: sorted.length - train.length - validation.length - test.length,
    boundaries: [b1, b2],
  };
}
