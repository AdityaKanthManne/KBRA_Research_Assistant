import { projectDeal, type DealConfig } from "./structured-deal";
import type { MortgageLoan } from "./mortgage-data";
self.onmessage = (
  e: MessageEvent<{
    loans: MortgageLoan[];
    pds: number[];
    recovery: number;
    config: DealConfig;
  }>,
) => {
  try {
    const { loans, pds, recovery, config } = e.data;
    self.postMessage({
      type: "complete",
      rows: projectDeal(loans, pds, recovery, config),
    });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
