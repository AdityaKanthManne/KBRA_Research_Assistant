export type WaterfallConfig = {
  collateral: number;
  defaultRate: number;
  recovery: number;
  delay: number;
  prepay: number;
  assetRate: number;
  seniorShare: number;
  mezzShare: number;
  seniorCoupon: number;
  mezzCoupon: number;
  reserve: number;
  fee: number;
  term: number;
};
export const DEFAULT_WATERFALL: WaterfallConfig = {
  collateral: 1000000,
  defaultRate: 0.05,
  recovery: 0.4,
  delay: 3,
  prepay: 0.1,
  assetRate: 0.08,
  seniorShare: 0.7,
  mezzShare: 0.25,
  seniorCoupon: 0.04,
  mezzCoupon: 0.06,
  reserve: 20000,
  fee: 0.01,
  term: 36,
};
export type WaterfallMonth = {
  month: number;
  collateral: number;
  defaults: number;
  recoveries: number;
  collections: number;
  fees: number;
  seniorInterestDue: number;
  seniorInterest: number;
  seniorPrincipal: number;
  seniorBalance: number;
  mezzInterestDue: number;
  mezzInterest: number;
  mezzPrincipal: number;
  mezzBalance: number;
  equity: number;
  reserve: number;
  shortfall: number;
};
export function simulateWaterfall(c: WaterfallConfig): WaterfallMonth[] {
  if (
    c.collateral <= 0 ||
    c.seniorShare < 0 ||
    c.mezzShare < 0 ||
    c.seniorShare + c.mezzShare > 1.000001 ||
    c.term < 1 ||
    c.delay < 0 ||
    !Number.isInteger(c.term) ||
    !Number.isInteger(c.delay) ||
    [
      c.defaultRate,
      c.recovery,
      c.prepay,
      c.assetRate,
      c.seniorCoupon,
      c.mezzCoupon,
      c.fee,
    ].some((v) => v < 0 || v > 1) ||
    c.reserve < 0 ||
    !Object.values(c).every(Number.isFinite)
  )
    throw new Error("Invalid waterfall assumptions.");
  let collateral = c.collateral,
    senior = c.collateral * c.seniorShare,
    mezz = c.collateral * c.mezzShare,
    reserve = c.reserve;
  const defaultMonthly = 1 - Math.pow(1 - c.defaultRate, 1 / 12),
    prepayMonthly = 1 - Math.pow(1 - c.prepay, 1 / 12);
  const recoveryQueue = Array(c.term + c.delay + 1).fill(0) as number[];
  const rows: WaterfallMonth[] = [];
  for (let month = 1; month <= c.term + c.delay; month++) {
    const defaults = month <= c.term ? collateral * defaultMonthly : 0;
    collateral -= defaults;
    if (defaults) recoveryQueue[month + c.delay] += defaults * c.recovery;
    const recoveries = recoveryQueue[month] || 0;
    const interest = month <= c.term ? (collateral * c.assetRate) / 12 : 0;
    const scheduled = month <= c.term ? collateral / (c.term - month + 1) : 0;
    const prepaid =
      month <= c.term ? (collateral - scheduled) * prepayMonthly : 0;
    collateral = Math.max(0, collateral - scheduled - prepaid);
    const collections = interest + scheduled + prepaid + recoveries;
    let cash = collections;
    const feeDue =
      month <= c.term ? ((collateral + scheduled + prepaid) * c.fee) / 12 : 0;
    const seniorInterestDue = (senior * c.seniorCoupon) / 12,
      mezzInterestDue = (mezz * c.mezzCoupon) / 12;
    // Reserve covers fee and senior interest shortages; any balance releases at final maturity.
    const draw =
      month === c.term + c.delay
        ? reserve
        : Math.min(reserve, Math.max(0, feeDue + seniorInterestDue - cash));
    reserve -= draw;
    cash += draw;
    const pay = (due: number) => {
      const amount = Math.min(cash, Math.max(0, due));
      cash -= amount;
      return amount;
    };
    const fees = pay(feeDue),
      seniorInterest = pay(seniorInterestDue);
    const seniorPrincipal = pay(senior);
    senior = Math.max(0, senior - seniorPrincipal);
    const mezzInterest = pay(mezzInterestDue);
    const mezzPrincipal = senior < 0.000001 ? pay(mezz) : 0;
    mezz = Math.max(0, mezz - mezzPrincipal);
    const shortfall =
      feeDue -
      fees +
      seniorInterestDue -
      seniorInterest +
      mezzInterestDue -
      mezzInterest +
      (month === c.term + c.delay ? senior + mezz : 0);
    rows.push({
      month,
      collateral,
      defaults,
      recoveries,
      collections,
      fees,
      seniorInterestDue,
      seniorInterest,
      seniorPrincipal,
      seniorBalance: senior,
      mezzInterestDue,
      mezzInterest,
      mezzPrincipal,
      mezzBalance: mezz,
      equity: Math.max(0, cash),
      reserve,
      shortfall: Math.max(0, shortfall),
    });
  }
  return rows;
}
