"use client";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  BarChart,
  Bar,
  Legend,
} from "recharts";
type Point = Record<string, string | number>;
const palette = ["#a57512", "#35434a", "#44747a", "#a85038", "#6476a6"];
export default function Chart({
  data,
  lines,
  x = "date",
  kind = "area",
  height = 260,
  percent = false,
  precision = 0,
  linear = false,
}: {
  data: Point[];
  lines: string[];
  x?: string;
  kind?: "area" | "line" | "bar";
  height?: number;
  percent?: boolean;
  precision?: number;
  linear?: boolean;
}) {
  const axes = [
    <CartesianGrid
      key="grid"
      vertical={false}
      stroke="var(--border)"
      strokeDasharray="3 5"
    />,
    <XAxis
      key="x"
      dataKey={x}
      tick={{ fontSize: 11, fill: "var(--muted)" }}
      axisLine={false}
      tickLine={false}
      minTickGap={40}
      tickFormatter={(v) =>
        typeof v === "string" && v.includes("-") ? v.slice(0, 7) : String(v)
      }
    />,
    <YAxis
      key="y"
      tick={{ fontSize: 11, fill: "var(--muted)" }}
      tickFormatter={(v) =>
        percent
          ? `${(v * 100).toFixed(0)}%`
          : Math.abs(v) >= 1e6
            ? `${(v / 1e6).toFixed(0)}m`
            : Math.abs(v) >= 1000
              ? `${(v / 1000).toFixed(0)}k`
              : Number(v).toFixed(precision)
      }
      width={48}
      axisLine={false}
      tickLine={false}
    />,
    <Tooltip
      key="tooltip"
      contentStyle={{
        border: "1px solid var(--border)",
        borderRadius: 10,
        background: "var(--card)",
        fontSize: 12,
      }}
      formatter={(v: number) =>
        percent
          ? `${(v * 100).toFixed(2)}%`
          : v.toLocaleString("en-US", { maximumFractionDigits: 2 })
      }
    />,
  ];
  return (
    <div
      style={{ width: "100%", height }}
      role="img"
      aria-label={`${lines.join(", ")} by ${x}. Hover a point for exact values.`}
    >
      <ResponsiveContainer width="100%" height="100%">
        {kind === "bar" ? (
          <BarChart data={data}>
            {axes}
            <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
            {lines.map((l, i) => (
              <Bar
                isAnimationActive={false}
                key={l}
                dataKey={l}
                fill={palette[i % palette.length]}
                radius={[4, 4, 0, 0]}
                maxBarSize={50}
              />
            ))}
          </BarChart>
        ) : kind === "line" ? (
          <LineChart data={data}>
            {axes}
            <Legend iconType="plainline" wrapperStyle={{ fontSize: 11 }} />
            {lines.map((l, i) => (
              <Line
                isAnimationActive={false}
                key={l}
                type={linear ? "linear" : "monotone"}
                dataKey={l}
                stroke={palette[i % palette.length]}
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 4 }}
              />
            ))}
          </LineChart>
        ) : (
          <AreaChart data={data}>
            <defs>
              <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2a7367" stopOpacity={0.16} />
                <stop offset="100%" stopColor="#2a7367" stopOpacity={0.005} />
              </linearGradient>
            </defs>
            {axes}
            {lines.map((l, i) => (
              <Area
                isAnimationActive={false}
                key={l}
                type="monotone"
                dataKey={l}
                stroke={palette[i % palette.length]}
                fill={i === 0 ? "url(#chartFill)" : "transparent"}
                strokeWidth={2}
                activeDot={{ r: 4 }}
              />
            ))}
          </AreaChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
