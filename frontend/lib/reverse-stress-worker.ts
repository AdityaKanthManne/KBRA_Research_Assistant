import {
  simulateCredit,
  stressProbabilities,
  calibrateMean,
  logit,
  SCENARIOS,
  allocateLoss,
} from "./credit-transmission";
import { sigmoid, type MortgageLoan } from "./mortgage-data";
import { projectDeal, type DealConfig } from "./structured-deal";
export type ReverseVariable =
  | "Default odds"
  | "Recovery"
  | "Portfolio loss"
  | "Correlation"
  | "Prepayment"
  | "Recovery lag";
export type ReverseTarget =
  | "Senior first loss"
  | "Junior first loss"
  | "Equity fully impaired"
  | "Reserve depleted"
  | "Interest coverage breach";
export type ReverseRequest = {
  variable: ReverseVariable;
  target: ReverseTarget;
  loans: MortgageLoan[];
  base: number[];
  scenario: typeof SCENARIOS.Baseline;
  deal: DealConfig;
  seed: number;
};
self.onmessage = (e: MessageEvent<ReverseRequest>) => {
  try {
    const { variable, target, loans, base, scenario, deal, seed } = e.data;
    if (
      variable === "Portfolio loss" &&
      (target === "Reserve depleted" || target === "Interest coverage breach")
    )
      throw new Error(
        "Portfolio loss has no defined monthly timing. Select a monthly risk driver for this target.",
      );
    const balance = loans.reduce((s, l) => s + l.current_balance, 0);
    const ranges: Record<ReverseVariable, [number, number]> = {
      "Default odds": [0, 8],
      Recovery: [0, scenario.recovery],
      "Portfolio loss": [0, balance],
      Correlation: [0, 0.9],
      Prepayment: [0, 1],
      "Recovery lag": [0, 36],
    };
    const [lo, hi] = ranges[variable];
    const expensive = variable === "Default odds" || variable === "Correlation";
    const evaluate = (x: number) => {
      let loss = 0,
        rows: ReturnType<typeof projectDeal> | null = null;
      const s = { ...scenario },
        d = { ...deal };
      let p = stressProbabilities(base, s);
      if (variable === "Default odds") p = p.map((v) => sigmoid(logit(v) + x));
      if (variable === "Recovery") s.recovery = x;
      if (variable === "Correlation") s.rho = x;
      if (variable === "Prepayment") d.prepay = x;
      if (variable === "Recovery lag") d.lag = Math.round(x);
      if (variable === "Portfolio loss") loss = x;
      else if (
        variable === "Prepayment" ||
        variable === "Recovery lag" ||
        target === "Reserve depleted" ||
        target === "Interest coverage breach"
      ) {
        rows = projectDeal(loans, p, s.recovery, d);
        loss = rows[rows.length - 1].balances.reduce((a, b) => a + b, 0);
      } else {
        const sim = simulateCredit({
          loans,
          base: p,
          stress: p,
          scenario: s,
          paths: 500,
          seed,
        });
        loss = sim.stress.p99;
      }
      if (target === "Reserve depleted")
        return d.reserve - Math.min(...rows!.map((r) => r.reserve));
      if (target === "Interest coverage breach")
        return Math.max(
          0,
          d.ic -
            Math.min(...rows!.flatMap((r) => (r.ic === null ? [] : [r.ic]))),
        );
      if (rows) {
        const unpaid = rows[rows.length - 1].balances;
        if (target === "Senior first loss") return unpaid[0];
        if (target === "Junior first loss")
          return unpaid[Math.max(0, unpaid.length - 1)];
        const netDefaults = rows.reduce(
          (s, r) => s + r.defaults - r.recoveries,
          0,
        );
        return Math.min(
          d.tranches[d.tranches.length - 1].principal,
          Math.max(0, netDefaults),
        );
      }
      const a = allocateLoss(loss, d.tranches);
      return target === "Senior first loss"
        ? a[0].loss
        : target === "Junior first loss"
          ? a[Math.max(0, a.length - 2)].loss
          : a[a.length - 1].loss;
    };
    // Search direction is increasing stress. Recovery moves from current recovery toward zero.
    const reversed = variable === "Recovery";
    const valueAt = (u: number) => (reversed ? hi - u : u);
    const points = Array.from({ length: 11 }, (_, i) => {
      const x = lo + ((hi - lo) * i) / 10;
      return { x: valueAt(x), y: evaluate(valueAt(x)) };
    });
    const targetValue =
      target === "Reserve depleted"
        ? deal.reserve - 0.01
        : target === "Equity fully impaired"
          ? deal.tranches[deal.tranches.length - 1].principal - 0.01
          : target === "Interest coverage breach"
            ? 1e-6
            : 0.01;
    const increasing = points.every(
      (p, i) => !i || p.y >= points[i - 1].y - 0.01,
    );
    let found = points.find((p) => p.y >= targetValue),
      method = "Grid search (11 points)";
    if (found && increasing && found !== points[0]) {
      const i = points.indexOf(found);
      let a = ((hi - lo) * (i - 1)) / 10 + lo,
        b = ((hi - lo) * i) / 10 + lo;
      for (let k = 0; k < (expensive ? 10 : 16); k++) {
        const m = (a + b) / 2;
        if (evaluate(valueAt(m)) >= targetValue) b = m;
        else a = m;
      }
      found = { x: valueAt(b), y: evaluate(valueAt(b)) };
      method = "Grid-checked bisection";
    }
    self.postMessage({
      type: "complete",
      variable,
      target,
      starting:
        variable === "Default odds"
          ? 0
          : variable === "Recovery"
            ? scenario.recovery
            : variable === "Correlation"
              ? scenario.rho
              : variable === "Prepayment"
                ? deal.prepay
                : variable === "Recovery lag"
                  ? deal.lag
                  : null,
      distance:
        found == null || variable === "Portfolio loss"
          ? null
          : found.x -
            (variable === "Default odds"
              ? 0
              : variable === "Recovery"
                ? scenario.recovery
                : variable === "Correlation"
                  ? scenario.rho
                  : variable === "Prepayment"
                    ? deal.prepay
                    : deal.lag),
      value: found?.x ?? null,
      outcome: found?.y ?? null,
      method,
      monotonic: increasing,
      points,
      basis:
        variable === "Prepayment" ||
        variable === "Recovery lag" ||
        target === "Reserve depleted" ||
        target === "Interest coverage breach"
          ? "Expected monthly cash flows; final unpaid debt or net collateral defaults for principal targets"
          : "Static p99 principal allocation (500 draws per point)",
    });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
