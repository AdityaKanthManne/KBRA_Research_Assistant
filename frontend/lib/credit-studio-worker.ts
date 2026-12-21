import { fitCreditModel, type DemoDataset } from "./browser-models";
import { CREDIT_FEATURES, sigmoid, type CreditFit } from "./credit-studio";
self.onmessage = (
  event: MessageEvent<{ data: DemoDataset; regularization: number }>,
) => {
  try {
    self.postMessage({
      type: "stage",
      name: "Fitting standardized logistic regression",
    });
    const { beta, means, scales, test, train } = fitCreditModel(
      event.data.data,
      event.data.regularization,
    );
    const predictions = test.map((r) => ({
      probability: sigmoid(
        beta[0] +
          CREDIT_FEATURES.reduce(
            (s, k, i) => s + (beta[i + 1] * (r[k] - means[i])) / scales[i],
            0,
          ),
      ),
      target: r.target,
    }));
    const fit: CreditFit = {
      beta,
      means,
      scales,
      predictions,
      trainCount: train.length,
    };
    self.postMessage({ type: "complete", fit });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
