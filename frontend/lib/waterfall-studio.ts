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
  timing: number;
  proRata: number;
  ocTrigger: number;
  icTrigger: number;
  diversion: number;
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
  timing: 0,
  proRata: 0,
  ocTrigger: 0,
  icTrigger: 0,
  diversion: 1,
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
  oc: number | null;
  ic: number | null;
  trigger: boolean;
  reserveDraw: number;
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
    c.timing < -1 ||
    c.timing > 1 ||
    ![0, 1].includes(c.proRata) ||
    ![0, 1].includes(c.diversion) ||
    c.ocTrigger < 0 ||
    c.icTrigger < 0 ||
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
    const timingWeight = 1 + c.timing * ((2 * (month - 0.5)) / c.term - 1);
    const monthlyHazard =
      c.timing === 0
        ? defaultMonthly
        : 1 - Math.pow(1 - c.defaultRate, Math.max(0, timingWeight) / 12);
    const defaults = month <= c.term ? collateral * monthlyHazard : 0;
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
    const oc = senior + mezz > 0 ? collateral / (senior + mezz) : null;
    const ic =
      seniorInterestDue + mezzInterestDue > 0
        ? interest / (seniorInterestDue + mezzInterestDue)
        : null;
    const trigger =
      (oc !== null && oc < c.ocTrigger) || (ic !== null && ic < c.icTrigger);
    const divert = trigger && c.diversion === 1;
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
    let seniorPrincipal = 0,
      mezzInterest = 0,
      mezzPrincipal = 0;
    if (c.proRata === 1 && !divert) {
      mezzInterest = pay(mezzInterestDue);
      const principalCash = Math.min(cash, senior + mezz);
      const debt = senior + mezz;
      seniorPrincipal = pay(debt ? (principalCash * senior) / debt : 0);
      mezzPrincipal = pay(debt ? (principalCash * mezz) / debt : 0);
    } else {
      seniorPrincipal = pay(senior);
      mezzInterest =
        divert && senior - seniorPrincipal > 0.000001
          ? 0
          : pay(mezzInterestDue);
      mezzPrincipal = senior - seniorPrincipal < 0.000001 ? pay(mezz) : 0;
    }
    senior = Math.max(0, senior - seniorPrincipal);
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
      oc,
      ic,
      trigger,
      reserveDraw: draw,
    });
  }
  return rows;
}

// Match total net collateral losses over the amortizing schedule to a scenario loss.
export function calibrateDefaultRate(
  config: WaterfallConfig,
  targetLoss: number,
) {
  if (targetLoss <= 0 || config.recovery >= 1) return 0;
  let lo = 0,
    hi = 1;
  for (let i = 0; i < 45; i++) {
    const mid = (lo + hi) / 2;
    const loss = simulateWaterfall({ ...config, defaultRate: mid }).reduce(
      (s, r) => s + r.defaults - r.recoveries,
      0,
    );
    if (loss < targetLoss) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
