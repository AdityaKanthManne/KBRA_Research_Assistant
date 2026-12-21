"use client";
import { useEffect, useRef, useState } from "react";
import { type SimulationResult } from "@/lib/monte-carlo";

export type View =
  | "paths"
  | "fan"
  | "density"
  | "histogram"
  | "cdf"
  | "drawdown"
  | "convergence";
export const VIEWS: [View, string][] = [
  ["paths", "Individual paths"],
  ["fan", "Fan chart"],
  ["density", "Density heatmap"],
  ["histogram", "Price histogram"],
  ["cdf", "Cumulative probability"],
  ["drawdown", "Drawdown distribution"],
  ["convergence", "Convergence"],
];
const money = (v: number) =>
  v.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  });
const compact = (v: number) =>
  Math.abs(v) >= 1000
    ? v.toLocaleString("en-US", {
        notation: "compact",
        maximumFractionDigits: 1,
      })
    : v.toFixed(1);
const LEFT = 72,
  RIGHT = 22,
  TOP = 24,
  BOTTOM = 44;

export default function SimulationChart({
  result,
  day,
  view,
  threshold,
  setThreshold,
  selected,
  compare,
  onSelect,
}: {
  result: SimulationResult;
  day: number;
  view: View;
  threshold: number;
  setThreshold: (v: number) => void;
  selected: number;
  compare: number | null;
  onSelect: (id: number) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 800, height: 390 });
  const drag = useRef(false);
  const c = result.config;
  const isPath = ["paths", "fan", "density"].includes(view);
  const plotW = Math.max(1, size.width - LEFT - RIGHT),
    plotH = size.height - TOP - BOTTOM;
  let low = 0,
    high = 1;
  if (isPath) {
    low = c.initial;
    high = c.initial;
    for (let d = 0; d <= c.days; d++) {
      low = Math.min(low, result.bands[d * 5]);
      high = Math.max(high, result.bands[d * 5 + 4]);
    }
    const pad = Math.max(c.initial * 0.025, (high - low) * 0.25);
    low = Math.max(c.initial * 0.001, low - pad);
    high += pad;
  } else if (view === "histogram" || view === "cdf") {
    low = c.initial * Math.exp(result.logMin);
    high = c.initial * Math.exp(result.logMax);
  } else if (view === "drawdown") {
    low = 0;
    high = 1;
  } else {
    low = Math.min(
      result.expectedMean,
      ...result.convergence.map((p) => p.mean - 1.96 * p.standardError),
    );
    high = Math.max(
      result.expectedMean,
      ...result.convergence.map((p) => p.mean + 1.96 * p.standardError),
    );
    const pad = Math.max(c.initial * 0.01, (high - low) * 0.2);
    low -= pad;
    high += pad;
  }
  const x = (v: number, min: number, max: number) =>
    LEFT + ((v - min) / (max - min || 1)) * plotW;
  const y = (v: number, min: number, max: number) =>
    TOP + plotH - ((v - min) / (max - min || 1)) * plotH;
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.max(280, Math.round(entry.contentRect.width));
      const height = Math.max(280, Math.round(entry.contentRect.height));
      setSize((s) =>
        s.width === width && s.height === height ? s : { width, height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    el.width = Math.round(size.width * ratio);
    el.height = Math.round(size.height * ratio);
    ctx.scale(ratio, ratio);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size.width, size.height);
    let xMin = 0,
      xMax = c.days,
      yMin = low,
      yMax = high;
    let counts: number[] = [];
    if (view === "histogram" || view === "cdf") {
      xMin = low;
      xMax = high;
      counts = Array.from(
        result.density.slice(day * result.bins, (day + 1) * result.bins),
      );
      yMin = 0;
      yMax = view === "cdf" ? 1 : Math.max(1, ...counts) / c.paths;
    } else if (view === "drawdown") {
      xMin = 0;
      xMax = 1;
      counts = Array.from(
        result.drawdownDensity.slice(day * 50, (day + 1) * 50),
      );
      yMin = 0;
      yMax = Math.max(1, ...counts) / c.paths;
    } else if (view === "convergence") {
      xMin = 0;
      xMax = c.paths;
    }
    const xx = (v: number) => x(v, xMin, xMax),
      yy = (v: number) => y(v, yMin, yMax);
    ctx.font = "11px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif";
    ctx.lineWidth = 1;
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 5; i++) {
      const value = yMin + ((yMax - yMin) * i) / 5,
        pos = yy(value);
      ctx.strokeStyle = "#e6e6e2";
      ctx.beginPath();
      ctx.moveTo(LEFT, pos);
      ctx.lineTo(LEFT + plotW, pos);
      ctx.stroke();
      ctx.fillStyle = "#62656b";
      ctx.textAlign = "right";
      ctx.fillText(
        isPath || view === "convergence"
          ? "$" + compact(value)
          : (value * 100).toFixed(0) + "%",
        LEFT - 9,
        pos,
      );
    }
    for (let i = 0; i <= 4; i++) {
      const value = xMin + ((xMax - xMin) * i) / 4,
        pos = xx(value);
      ctx.fillStyle = "#62656b";
      ctx.textAlign = i === 0 ? "left" : i === 4 ? "right" : "center";
      ctx.fillText(
        view === "drawdown"
          ? (value * 100).toFixed(0) + "%"
          : isPath
            ? "Day " + Math.round(value)
            : view === "convergence"
              ? compact(value)
              : "$" + compact(value),
        pos,
        TOP + plotH + 20,
      );
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT, TOP, plotW, plotH);
    ctx.clip();
    const line = (points: [number, number][], color: string, width = 1) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      points.forEach(([a, b], i) =>
        i ? ctx.lineTo(xx(a), yy(b)) : ctx.moveTo(xx(a), yy(b)),
      );
      ctx.stroke();
    };
    if (view === "paths") {
      const n = Math.min(c.displayed, c.paths),
        stride = c.days + 1;
      for (let i = 0; i < n; i++) {
        if (i === selected - 1 || i === compare! - 1) continue;
        ctx.strokeStyle = "rgba(100,116,166,.19)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (let d = 0; d <= day; d++) {
          const px = xx(d),
            py = yy(result.paths[i * stride + d]);
          if (d) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.stroke();
      }
      for (const [id, color] of [
        [selected, "#a57512"],
        [compare, "#c06332"],
      ] as const) {
        if (!id || id > n) continue;
        line(
          Array.from({ length: day + 1 }, (_, d) => [
            d,
            result.paths[(id - 1) * stride + d],
          ]),
          color,
          2.4,
        );
      }
    } else if (view === "fan") {
      const band = (a: number, b: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let d = 0; d <= day; d++) {
          const px = xx(d),
            py = yy(result.bands[d * 5 + a]);
          if (d) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        for (let d = day; d >= 0; d--)
          ctx.lineTo(xx(d), yy(result.bands[d * 5 + b]));
        ctx.closePath();
        ctx.fill();
      };
      band(0, 4, "#e6d5a0");
      band(1, 3, "#c4a34b");
      line(
        Array.from({ length: day + 1 }, (_, d) => [d, result.bands[d * 5 + 2]]),
        "#6b4b00",
        2,
      );
    } else if (view === "density") {
      for (let d = 0; d <= day; d++) {
        let max = 1;
        for (let b = 0; b < result.bins; b++)
          max = Math.max(max, result.density[d * result.bins + b]);
        for (let b = 0; b < result.bins; b++) {
          const count = result.density[d * result.bins + b];
          if (!count) continue;
          const p0 =
            c.initial *
            Math.exp(
              result.logMin +
                ((result.logMax - result.logMin) * b) / result.bins,
            );
          const p1 =
            c.initial *
            Math.exp(
              result.logMin +
                ((result.logMax - result.logMin) * (b + 1)) / result.bins,
            );
          const intensity = Math.sqrt(count / max);
          ctx.fillStyle = `rgba(${Math.round(35 + 195 * intensity)},${Math.round(53 + 124 * intensity)},${Math.round(92 - 55 * intensity)},.95)`;
          ctx.fillRect(
            xx(d) - plotW / c.days / 2,
            yy(p1),
            plotW / c.days + 1,
            Math.max(1, yy(p0) - yy(p1) + 1),
          );
        }
      }
    } else if (view === "histogram" || view === "drawdown") {
      const edges = counts.length;
      for (let i = 0; i < edges; i++) {
        const a =
          view === "drawdown"
            ? i / edges
            : c.initial *
              Math.exp(
                result.logMin + ((result.logMax - result.logMin) * i) / edges,
              );
        const b =
          view === "drawdown"
            ? (i + 1) / edges
            : c.initial *
              Math.exp(
                result.logMin +
                  ((result.logMax - result.logMin) * (i + 1)) / edges,
              );
        ctx.fillStyle = "#a57512";
        ctx.fillRect(
          xx(a),
          yy(counts[i] / c.paths),
          Math.max(1, xx(b) - xx(a) - 1),
          TOP + plotH - yy(counts[i] / c.paths),
        );
      }
    } else if (view === "cdf") {
      let total = 0;
      const points: [number, number][] = [[low, 0]];
      counts.forEach((n, i) => {
        total += n;
        points.push([
          c.initial *
            Math.exp(
              result.logMin +
                ((result.logMax - result.logMin) * (i + 1)) / counts.length,
            ),
          total / c.paths,
        ]);
      });
      line(points, "#a57512", 2.5);
    } else {
      const upper = result.convergence.map(
        (p) => [p.paths, p.mean + 1.96 * p.standardError] as [number, number],
      );
      const lower = [...result.convergence]
        .reverse()
        .map(
          (p) => [p.paths, p.mean - 1.96 * p.standardError] as [number, number],
        );
      ctx.beginPath();
      [...upper, ...lower].forEach(([a, b], i) =>
        i ? ctx.lineTo(xx(a), yy(b)) : ctx.moveTo(xx(a), yy(b)),
      );
      ctx.closePath();
      ctx.fillStyle = "#d5ad4650";
      ctx.fill();
      line(
        [
          [0, result.expectedMean],
          [c.paths, result.expectedMean],
        ],
        "#94a3b8",
        1,
      );
      line(
        result.convergence.map((p) => [p.paths, p.mean]),
        "#a57512",
        2.5,
      );
    }
    if (isPath && threshold >= low && threshold <= high) {
      ctx.setLineDash([6, 4]);
      line(
        [
          [0, threshold],
          [c.days, threshold],
        ],
        "#a44436",
        1.5,
      );
      ctx.setLineDash([]);
    }
    ctx.restore();
    ctx.fillStyle = "#62656b";
    ctx.textAlign = "left";
    ctx.font = "11px -apple-system, sans-serif";
    ctx.fillText(
      isPath
        ? "Price (USD)"
        : view === "convergence"
          ? "Mean terminal price"
          : "Share of paths",
      LEFT,
      11,
    );
    if (isPath && threshold >= low && threshold <= high) {
      ctx.fillStyle = "#a44436";
      ctx.textAlign = "right";
      ctx.fillText(
        money(threshold),
        LEFT + plotW - 4,
        Math.max(TOP + 8, yy(threshold) - 8),
      );
    }
  }, [
    result,
    day,
    view,
    threshold,
    selected,
    compare,
    size,
    low,
    high,
    plotW,
    plotH,
  ]);

  const pointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPath) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left,
      py = e.clientY - rect.top;
    if (drag.current) {
      const v = high - ((py - TOP) / plotH) * (high - low);
      setThreshold(Math.max(c.initial * 0.001, Math.round(v * 100) / 100));
      return;
    }
    const thresholdY = y(threshold, low, high);
    if (Math.abs(py - thresholdY) < 12) {
      drag.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (view === "paths") {
      const d = Math.max(
        0,
        Math.min(day, Math.round(((px - LEFT) / plotW) * c.days)),
      );
      const target = high - ((py - TOP) / plotH) * (high - low);
      let best = Infinity,
        id = 1;
      for (let i = 0; i < Math.min(c.displayed, c.paths); i++) {
        const diff = Math.abs(result.paths[i * (c.days + 1) + d] - target);
        if (diff < best) {
          best = diff;
          id = i + 1;
        }
      }
      onSelect(id);
    }
  };
  return (
    <div className="simulation-canvas-wrap">
      <canvas
        ref={canvas}
        aria-label={VIEWS.find((v) => v[0] === view)?.[1] + " simulation chart"}
        role="img"
        onPointerDown={pointer}
        onPointerMove={(e) => {
          if (drag.current) pointer(e);
        }}
        onPointerUp={() => {
          drag.current = false;
        }}
        onPointerCancel={() => {
          drag.current = false;
        }}
      />
      <div className="simulation-chart-caption">
        {view === "paths"
          ? "Click a path to inspect it. Drag the red price line to change the threshold."
          : view === "fan"
            ? "Outer band: 5th–95th percentile · Inner band: 25th–75th · Line: median. Binned estimates."
            : view === "density"
              ? "Brighter cells indicate more paths relative to the busiest price bin on that day."
              : view === "convergence"
                ? "Running mean terminal price as the number of simulated paths increases."
                : "Binned distribution across all simulated paths at the selected day."}
      </div>
    </div>
  );
}
