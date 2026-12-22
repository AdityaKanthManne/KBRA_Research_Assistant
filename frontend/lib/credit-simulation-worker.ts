import { simulateCredit, type SimulationInput } from "./credit-transmission";
self.onmessage = (e: MessageEvent<SimulationInput>) => {
  try {
    const result = simulateCredit(e.data, (done) =>
      self.postMessage({ type: "progress", done }),
    );
    (
      self as unknown as {
        postMessage: (message: unknown, transfer: Transferable[]) => void;
      }
    ).postMessage({ type: "complete", result }, [
      result.base.losses.buffer as ArrayBuffer,
      result.stress.losses.buffer as ArrayBuffer,
    ]);
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
