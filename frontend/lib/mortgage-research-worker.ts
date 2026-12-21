import {
  DEFAULT_MORTGAGE,
  generateMortgage,
  inspectMortgage,
  type MortgageConfig,
} from "./mortgage-data";
import { fitMortgageModels, type ModelOptions } from "./mortgage-models";
self.onmessage = (
  e: MessageEvent<{ config: MortgageConfig; model: ModelOptions }>,
) => {
  try {
    const stage = (name: string) => self.postMessage({ type: "stage", name });
    stage("Generating independent synthetic cohorts");
    const portfolio = generateMortgage(e.data.config);
    const cohort = generateMortgage({
      ...DEFAULT_MORTGAGE,
      seed: 43,
      count: 10000,
      balance: 2000000000,
      pd: DEFAULT_MORTGAGE.pd,
    });
    const train = cohort.slice(0, 6000),
      validation = cohort.slice(6000, 8000),
      test = cohort.slice(8000);
    const quality = inspectMortgage(portfolio, e.data.config.balance);
    const models = fitMortgageModels(
      train,
      validation,
      test,
      portfolio,
      e.data.model,
      stage,
    );
    self.postMessage({
      type: "complete",
      portfolio,
      quality,
      models,
      cohortQuality: inspectMortgage(cohort, 2000000000),
      split: {
        train: train.length,
        validation: validation.length,
        test: test.length,
      },
    });
  } catch (e) {
    self.postMessage({ type: "error", error: (e as Error).message });
  }
};
