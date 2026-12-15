import { STATIC_DEMO, assetPath } from "./deployment";
export type Run = {
  id: string;
  model: string;
  created_at: string;
  status: string;
  config: Record<string, unknown>;
  metrics: Record<string, number>;
  snapshot_hash: string;
  code_version: string;
  source_hash: string;
  duration_seconds: number;
  dataset_id: string;
  target: string;
  limitations: string[];
  training_period?: string[];
  holdout_period?: string[];
  coefficients?: Record<string, number>;
  leakage_checks?: string[];
  calibration?: { predicted: number; observed: number }[];
  evaluation?: {
    date: string;
    actual: number;
    predicted: number;
    baseline: number;
    residual: number;
  }[];
  bands?: {
    day: number;
    p05: number;
    p25: number;
    median: number;
    p75: number;
    p95: number;
  }[];
  scenarios?: Scenario[];
  forecast_price?: number;
  excluded?: Record<string, number>;
  cohorts?: { year: string; loans: number; observed_event_rate: number }[];
};
export type Scenario = {
  name: string;
  pd: number;
  lgd: number;
  ead: number;
  expected_loss?: number;
};
export type Fact = {
  metric: string;
  concept: string;
  taxonomy: string;
  value: number;
  unit: string;
  start: string | null;
  end: string;
  filed: string;
  form: string;
  accession: string;
  source_url: string | null;
  retrieved_at: string;
  source: string;
};
export type Company = {
  ticker?: string;
  cik: string;
  name: string;
  sector?: string;
  facts: Fact[];
  prices?: { date: string; close: number }[];
  source: string;
  as_of: string;
  period: string;
};
export type CompanyOption = { ticker: string; cik: string; name: string };
export type Report = {
  id: string;
  run_id: string;
  created_at?: string;
  pdf_url?: string;
  html_url?: string;
};
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (STATIC_DEMO)
    return (await import("./browser-api")).browserApi<T>(path, body);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const res = await fetch(assetPath("/api" + path), {
      signal: controller.signal,
      ...(body !== undefined
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
          }
        : {}),
    });
    if (!res.ok) {
      let message = "Service unavailable. Check that the backend is running.";
      try {
        const data = await res.json();
        message =
          typeof data.detail === "string"
            ? data.detail
            : JSON.stringify(data.detail);
      } catch {}
      throw new Error(message);
    }
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError")
      throw new Error(
        "Request timed out. Check Research Runs before retrying; the server may have completed it.",
      );
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}
export const money = (v: number, digits = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
  }).format(v);
export const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
export const human = (s: string) => s.replaceAll("_", " ");
