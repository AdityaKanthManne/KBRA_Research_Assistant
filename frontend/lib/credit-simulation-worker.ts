import {
  creditSimulationSteps,
  type SimulationInput,
} from "./credit-transmission";
let iterator: ReturnType<typeof creditSimulationSteps> | null = null;
let paused = false;
let scheduled = false;
function schedule() {
  if (scheduled || paused || !iterator) return;
  scheduled = true;
  setTimeout(pump, 0);
}
function pump() {
  scheduled = false;
  if (paused || !iterator) return;
  try {
    for (let batch = 0; batch < 10; batch++) {
      const step = iterator.next();
      if (step.done) {
        const result = step.value;
        iterator = null;
        (
          self as unknown as {
            postMessage: (message: unknown, transfer: Transferable[]) => void;
          }
        ).postMessage({ type: "complete", result }, [
          result.base.losses.buffer as ArrayBuffer,
          result.stress.losses.buffer as ArrayBuffer,
        ]);
        return;
      }
      self.postMessage({ type: "progress", done: step.value });
    }
    schedule();
  } catch (e) {
    iterator = null;
    self.postMessage({ type: "error", error: (e as Error).message });
  }
}
self.onmessage = (
  e: MessageEvent<SimulationInput | { control: "pause" | "resume" }>,
) => {
  if ("control" in e.data) {
    paused = e.data.control === "pause";
    if (!paused) schedule();
    return;
  }
  paused = false;
  iterator = creditSimulationSteps(e.data);
  schedule();
};
