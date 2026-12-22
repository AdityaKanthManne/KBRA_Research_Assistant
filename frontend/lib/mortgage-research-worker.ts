import {
  DEFAULT_MORTGAGE,
  generateMortgage,
  inspectMortgage,
  type MortgageConfig,
  type MortgageLoan,
} from "./mortgage-data";
import { fitMortgageModels, type ModelOptions } from "./mortgage-models";
import { splitHistoricalMortgage } from "./mortgage-import";
self.onmessage = (
  e: MessageEvent<{
    config: MortgageConfig;
    model: ModelOptions;
    historical?: MortgageLoan[];
  }>,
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
    const split = e.data.historical
      ? splitHistoricalMortgage(e.data.historical)
      : {
          train: cohort.slice(0, 6000),
          validation: cohort.slice(6000, 8000),
          test: cohort.slice(8000),
          excluded: 0,
        };
    const { train, validation, test } = split;
    if (
      new Set([...train, ...validation, ...test].map((l) => l.loan_id)).size !==
      train.length + validation.length + test.length
    )
      throw new Error("Borrower overlap detected.");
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
      cohortQuality: inspectMortgage(
        [...train, ...validation, ...test],
        [...train, ...validation, ...test].reduce(
          (s, l) => s + l.current_balance,
          0,
        ),
      ),
      excluded: split.excluded,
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
