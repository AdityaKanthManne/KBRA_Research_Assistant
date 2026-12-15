import { compute } from "./browser-models";
self.onmessage = (event) => {
  try {
    const { model, data, config } = event.data;
    self.postMessage({ result: compute(model, data, config) });
  } catch (error) {
    self.postMessage({ error: (error as Error).message });
  }
};
