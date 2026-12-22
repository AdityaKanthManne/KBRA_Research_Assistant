import {
  allocateLoss,
  DEFAULT_TRANCHES,
  type Tranche,
} from "./credit-transmission";
import type { MortgageLoan } from "./mortgage-data";

export type DealConfig = {
  tranches: Tranche[];
  reserve: number;
  fee: number;
  oc: number;
  ic: number;
  lag: number;
  prepay: number;
  divert: boolean;
  proRata: boolean;
};
export const DEFAULT_DEAL: DealConfig = {
  tranches: DEFAULT_TRANCHES.map((t) => ({ ...t })),
  reserve: 10000000,
  fee: 0.005,
  oc: 1.05,
  ic: 1.1,
  lag: 6,
  prepay: 0.08,
  divert: true,
  proRata: false,
};
export type DealMonth = {
  month: number;
  begin: number;
  interest: number;
  scheduled: number;
  prepay: number;
  defaults: number;
  recoveries: number;
  fees: number;
  reserveDraw: number;
  reserve: number;
  interestPaid: number[];
  principalPaid: number[];
  balances: number[];
  residual: number;
  shortfall: number;
  oc: number | null;
  ic: number | null;
  trigger: boolean;
  reconciliation: number;
};
export function validateDeal(c: DealConfig, balance: number) {
  if (
    c.tranches.length < 2 ||
    c.tranches.length > 8 ||
    c.tranches[c.tranches.length - 1].coupon !== 0 ||
    c.tranches.some(
      (t) =>
        !t.name ||
        !Number.isFinite(t.principal) ||
        t.principal < 0 ||
        !Number.isFinite(t.coupon) ||
        t.coupon < 0 ||
        t.coupon > 1,
    ) ||
    Math.abs(c.tranches.reduce((s, t) => s + t.principal, 0) - balance) >
      0.01 ||
    !Number.isInteger(c.lag) ||
    c.lag < 0 ||
    c.lag > 60 ||
    c.reserve < 0 ||
    c.fee < 0 ||
    c.fee > 1 ||
    c.prepay < 0 ||
    c.prepay > 1 ||
    c.oc < 0 ||
    c.ic < 0 ||
    ![c.reserve, c.fee, c.prepay, c.oc, c.ic].every(Number.isFinite)
  )
    throw new Error(
      "Deal balances must reconcile to collateral and assumptions must be valid.",
    );
}
function payment(balance: number, rate: number, months: number) {
  const r = rate / 12;
  return r === 0
    ? balance / months
    : (balance * r) / -Math.expm1(-months * Math.log1p(r));
}
// Expected monthly cash flows. Each loan's 12-month PD is converted to a constant
// conditional monthly hazard. Cash flow projections are distinct from static loss allocation.
export function projectDeal(
  loans: MortgageLoan[],
  pds: number[],
  recovery: number,
  c: DealConfig,
): DealMonth[] {
  const total = loans.reduce((s, l) => s + l.current_balance, 0);
  validateDeal(c, total);
  if (
    pds.length !== loans.length ||
    pds.some((p) => !Number.isFinite(p) || p < 0 || p > 1) ||
    recovery < 0 ||
    recovery > 1
  )
    throw new Error("Invalid loan cash flow inputs.");
  const balances = Float64Array.from(loans, (l) => l.current_balance);
  const hazards = Float64Array.from(pds, (p) => 1 - Math.pow(1 - p, 1 / 12));
  const prepay = 1 - Math.pow(1 - c.prepay, 1 / 12),
    maxTerm = Math.max(...loans.map((l) => l.remaining_term));
  const queue = new Float64Array(maxTerm + c.lag + 1);
  const debt = c.tranches.slice(0, -1).map((t) => t.principal);
  let reserve = c.reserve,
    begin = total;
  const rows: DealMonth[] = [];
  for (let month = 1; month <= maxTerm + c.lag; month++) {
    let interest = 0,
      scheduled = 0,
      prepaid = 0,
      defaults = 0,
      end = 0;
    for (let i = 0; i < loans.length; i++) {
      const b = balances[i],
        remaining = loans[i].remaining_term - month + 1;
      if (b <= 0 || remaining <= 0) continue;
      const d = b * hazards[i],
        performing = b - d,
        interestDue = (performing * loans[i].interest_rate) / 12;
      const principal = Math.min(
        performing,
        Math.max(
          0,
          payment(performing, loans[i].interest_rate, remaining) - interestDue,
        ),
      );
      const pp = (performing - principal) * prepay;
      balances[i] = Math.max(0, performing - principal - pp);
      defaults += d;
      interest += interestDue;
      scheduled += principal;
      prepaid += pp;
      end += balances[i];
    }
    if (month + c.lag < queue.length)
      queue[month + c.lag] += defaults * recovery;
    const recoveries = queue[month] || 0,
      feesDue = (begin * c.fee) / 12;
    const due = c.tranches
      .slice(0, -1)
      .map((t, i) => (debt[i] * t.coupon) / 12);
    const debtTotal = debt.reduce((a, b) => a + b, 0),
      interestDue = due.reduce((a, b) => a + b, 0);
    const oc = debtTotal ? end / debtTotal : null,
      ic = interestDue ? interest / interestDue : null;
    const trigger = (oc !== null && oc < c.oc) || (ic !== null && ic < c.ic);
    const incoming = interest + scheduled + prepaid + recoveries;
    const reserveDraw =
      month === maxTerm + c.lag
        ? reserve
        : Math.min(reserve, Math.max(0, feesDue + due[0] - incoming));
    reserve -= reserveDraw;
    let cash = incoming + reserveDraw;
    const pay = (amount: number) => {
      const x = Math.min(cash, Math.max(0, amount));
      cash -= x;
      return x;
    };
    const fees = pay(feesDue),
      interestPaid = due.map(() => 0),
      principalPaid = debt.map(() => 0);
    const divert = c.divert && trigger;
    if (divert) {
      interestPaid[0] = pay(due[0]);
      principalPaid[0] = pay(debt[0]);
      debt[0] -= principalPaid[0];
      if (debt[0] < 0.000001) {
        for (let i = 1; i < debt.length; i++) {
          interestPaid[i] = pay(due[i]);
          principalPaid[i] = pay(debt[i]);
          debt[i] -= principalPaid[i];
        }
      }
    } else {
      for (let i = 0; i < debt.length; i++) interestPaid[i] = pay(due[i]);
      const totalDebt = debt.reduce((a, b) => a + b, 0);
      const principalCash = Math.min(cash, totalDebt);
      for (let i = 0; i < debt.length; i++) {
        principalPaid[i] = pay(
          c.proRata && totalDebt
            ? (principalCash * debt[i]) / totalDebt
            : debt[i],
        );
      }
      for (let i = 0; i < debt.length; i++)
        debt[i] = Math.max(0, debt[i] - principalPaid[i]);
    }
    const residual = cash;
    const shortfall =
      due.reduce((s, v, i) => s + v - interestPaid[i], 0) +
      Math.max(0, feesDue - fees) +
      (month === maxTerm + c.lag ? debt.reduce((a, b) => a + b, 0) : 0);
    const outgoing =
      fees +
      interestPaid.reduce((a, b) => a + b, 0) +
      principalPaid.reduce((a, b) => a + b, 0) +
      residual;
    rows.push({
      month,
      begin,
      interest,
      scheduled,
      prepay: prepaid,
      defaults,
      recoveries,
      fees,
      reserveDraw,
      reserve,
      interestPaid,
      principalPaid,
      balances: [...debt],
      residual,
      shortfall,
      oc,
      ic,
      trigger,
      reconciliation: incoming + reserveDraw - outgoing,
    });
    begin = end;
  }
  return rows;
}
export function dealSummary(rows: DealMonth[], c: DealConfig) {
  const debt = c.tranches.slice(0, -1);
  return debt.map((t, i) => {
    const paid = rows.reduce((s, r) => s + r.principalPaid[i], 0);
    return {
      name: t.name,
      paid,
      unpaid: rows[rows.length - 1].balances[i],
      wal: paid
        ? rows.reduce((s, r) => s + (r.month / 12) * r.principalPaid[i], 0) /
          paid
        : null,
    };
  });
}
export function staticImpairment(loss: number, c: DealConfig) {
  return allocateLoss(loss, c.tranches);
}
export type ReverseResult = {
  value: number | null;
  method: string;
  monotonic: boolean;
  points: { x: number; y: number }[];
};
export function reverseSearch(
  fn: (x: number) => number,
  lo: number,
  hi: number,
  target: number,
): ReverseResult {
  const points = Array.from({ length: 41 }, (_, i) => ({
    x: lo + ((hi - lo) * i) / 40,
    y: fn(lo + ((hi - lo) * i) / 40),
  }));
  const increasing = points.every(
    (p, i) => !i || p.y >= points[i - 1].y - 1e-7,
  );
  const decreasing = points.every(
    (p, i) => !i || p.y <= points[i - 1].y + 1e-7,
  );
  const monotonic = increasing || decreasing;
  if (points[0].y >= target)
    return { value: lo, method: "Boundary", monotonic, points };
  if (increasing && points[40].y >= target) {
    let a = lo,
      b = hi;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (fn(m) >= target) b = m;
      else a = m;
    }
    return { value: b, method: "Grid-checked bisection", monotonic, points };
  }
  const hit = points.find((p) => p.y >= target);
  return {
    value: hit?.x ?? null,
    method: "Grid search (41 points)",
    monotonic,
    points,
  };
}
