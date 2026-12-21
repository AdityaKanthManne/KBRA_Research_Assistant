export const CREDIT_FEATURES = [
  "ltv",
  "dti",
  "credit_score",
  "loan_age",
  "interest_rate",
] as const;
export type CreditFeature = (typeof CREDIT_FEATURES)[number];
export type CreditProfile = Record<CreditFeature, number>;
export type CreditFit = {
  beta: number[];
  means: number[];
  scales: number[];
  predictions: { probability: number; target: number }[];
  trainCount: number;
};
export const sigmoid = (z: number) =>
  z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z));
export function explainCredit(fit: CreditFit, profile: CreditProfile) {
  const contributions = CREDIT_FEATURES.map((k, i) => {
    const standardized = (profile[k] - fit.means[i]) / fit.scales[i];
    return {
      feature: k,
      standardized,
      contribution: standardized * fit.beta[i + 1],
    };
  });
  const logOdds =
    fit.beta[0] + contributions.reduce((sum, c) => sum + c.contribution, 0);
  return { contributions, logOdds, probability: sigmoid(logOdds) };
}
export function thresholdMetrics(
  predictions: CreditFit["predictions"],
  threshold: number,
  falseNegativeCost: number,
) {
  let tp = 0,
    tn = 0,
    fp = 0,
    fn = 0;
  for (const r of predictions) {
    if (r.probability >= threshold) {
      if (r.target) tp++;
      else fp++;
    } else {
      if (r.target) fn++;
      else tn++;
    }
  }
  const precision = tp + fp ? tp / (tp + fp) : 0,
    recall = tp + fn ? tp / (tp + fn) : 0;
  return {
    tp,
    tn,
    fp,
    fn,
    precision,
    recall,
    f1:
      precision + recall ? (2 * precision * recall) / (precision + recall) : 0,
    fpr: fp + tn ? fp / (fp + tn) : 0,
    workload: tp + fp,
    cost: fp + falseNegativeCost * fn,
  };
}
export function operatingCurve(predictions: CreditFit["predictions"]) {
  return Array.from({ length: 101 }, (_, i) => {
    const threshold = 1 - i / 100;
    return { threshold, ...thresholdMetrics(predictions, threshold, 1) };
  });
}
