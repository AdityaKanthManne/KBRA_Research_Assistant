import { BASE_PATH, STATIC_DEMO } from "./deployment";
import type { Fact } from "./api";
export type Price = { date: string; close: number };
export type Security = {
  name: string;
  cik: string;
  ticker: string;
  type?: string;
  source?: string;
  id?: string;
  source_url?: string;
  details?: Record<string, string | null>;
};
export type Filing = {
  name: string;
  cik: string;
  annual: Fact[];
  quarterly: Fact[];
  as_of: string;
  source: string;
};
export const researchBase =
  process.env.NEXT_PUBLIC_RESEARCH_API_URL?.replace(/\/$/, "") ||
  BASE_PATH + "/api/research";
export async function researchFetch<T>(path: string): Promise<T> {
  if (STATIC_DEMO && !process.env.NEXT_PUBLIC_RESEARCH_API_URL) {
    const { staticResearch } = await import("./static-research");
    return (await staticResearch(path)) as T;
  }
  const response = await fetch(researchBase + path, {
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok && response.headers.get("content-type")?.includes("json")) {
    const error = await response.json().catch(() => null);
    if (typeof error?.detail === "string") throw new Error(error.detail);
  }
  if (!response.ok || !response.headers.get("content-type")?.includes("json"))
    throw new Error(
      "Live research service unavailable. Configure the research API or import your data.",
    );
  return response.json();
}
export function parsePrices(text: string): Price[] {
  const lines = text.trim().split(/\r?\n/);
  const header = lines
    .shift()!
    .split(",")
    .map((s) => s.trim().toLowerCase());
  const d = header.indexOf("date"),
    c =
      header.indexOf("adjusted_close") >= 0
        ? header.indexOf("adjusted_close")
        : header.indexOf("close");
  if (d < 0 || c < 0)
    throw new Error("CSV requires date and close or adjusted_close columns.");
  const rows = lines.filter(Boolean).map((line) => {
    const a = line.split(",");
    return { date: a[d], close: Number(a[c]) };
  });
  if (
    rows.length < 60 ||
    rows.length > 10000 ||
    rows.some(
      (r) =>
        !/^\d{4}-\d{2}-\d{2}$/.test(r.date) ||
        !Number.isFinite(r.close) ||
        r.close <= 0,
    ) ||
    new Set(rows.map((r) => r.date)).size !== rows.length
  )
    throw new Error("Provide 60–10,000 unique ISO dates and positive prices.");
  return rows.sort((a, b) => a.date.localeCompare(b.date));
}
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export type ModelResult = {
  name: string;
  alpha: number | null;
  beta: number | null;
  annualReturn: number;
  volatility: number;
  score: number;
  points: { date: string; value: number }[];
};
export function compareModels(
  prices: Price[],
  benchmark: Price[],
  lookback: number,
  risk: number,
  signalWindow = 20,
): ModelResult[] {
  const bench = new Map(benchmark.map((r) => [r.date, r.close]));
  const aligned = prices.filter((r) => bench.has(r.date));
  if (aligned.length < lookback + 25)
    throw new Error(
      "Need at least lookback + 25 matching benchmark and asset dates.",
    );
  const a = aligned.slice(-lookback - 1),
    r = a.slice(1).map((v, i) => v.close / a[i].close - 1),
    b = a
      .slice(1)
      .map((v, i) => bench.get(v.date)! / bench.get(a[i].date)! - 1);
  const rm = avg(r),
    bm = avg(b),
    variance = avg(b.map((v) => (v - bm) ** 2)),
    beta = variance
      ? avg(b.map((v, i) => (v - bm) * (r[i] - rm))) / variance
      : null;

  return ["Buy and hold", "Momentum", "Moving average"].map((name) => {
    let value = 1;
    const daily: number[] = [],
      points = [{ date: a[0].date, value: 1 }];
    for (let i = 1; i < a.length; i++) {
      const index = aligned.length - a.length + i;
      const past = aligned
        .slice(Math.max(0, index - signalWindow), index)
        .map((v) => v.close);
      const signal =
        name === "Buy and hold"
          ? true
          : name === "Momentum"
            ? index > signalWindow &&
              aligned[index - 1].close > aligned[index - 1 - signalWindow].close
            : a[i - 1].close > avg(past);
      const ret = signal ? r[i - 1] : 0;
      daily.push(ret);
      value *= 1 + ret;
      points.push({ date: a[i].date, value });
    }
    const mean = avg(daily),
      vol = Math.sqrt(avg(daily.map((v) => (v - mean) ** 2)) * 252);
    const strategyBeta = variance
      ? avg(b.map((v, i) => (v - bm) * (daily[i] - mean))) / variance
      : null;
    const strategyAlpha =
      strategyBeta === null ? null : (mean - strategyBeta * bm) * 252;
    const annualReturn = value ** (252 / daily.length) - 1;
    return {
      name,
      alpha: strategyAlpha,
      beta: strategyBeta,
      annualReturn,
      volatility: vol,
      score: annualReturn - risk * vol,
      points,
    };
  });
}
export type Note = { id: string; title: string; body: string };
export function download(name: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
