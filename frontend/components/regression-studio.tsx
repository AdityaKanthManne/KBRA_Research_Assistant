"use client";
import { useMemo, useRef, useState } from "react";
import {
  SAMPLE,
  fitRegression,
  type Observation,
} from "@/lib/regression-studio";
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const sx = (x: number) => 45 + (x + 5) * 39;
const sy = (y: number) => 255 - (y + 8) * 11;
const fmt = (n: number | null | undefined) => (n == null ? "—" : n.toFixed(3));
export default function RegressionStudio() {
  const [points, setPoints] = useState<Observation[]>(SAMPLE);
  const [window, setWindow] = useState(24),
    [quadratic, setQuadratic] = useState(false),
    [penalty, setPenalty] = useState(1);
  const [method, setMethod] = useState<"OLS" | "Ridge">("OLS");
  const [residuals, setResiduals] = useState(true),
    [squares, setSquares] = useState(false);
  const [band, setBand] = useState(false),
    [split, setSplit] = useState(true),
    [compare, setCompare] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null),
    dragging = useRef<number | null>(null),
    next = useRef(24);
  const ols = useMemo(
    () => fitRegression(points, window, quadratic, 0),
    [points, window, quadratic],
  );
  const ridge = useMemo(
    () => fitRegression(points, window, quadratic, penalty),
    [points, window, quadratic, penalty],
  );
  const fit = method === "OLS" ? ols : ridge;
  const trainIds = new Set(fit?.train.map((p) => p.id)),
    testIds = new Set(fit?.test.map((p) => p.id));
  const grid = Array.from({ length: 101 }, (_, i) => -5 + i / 10);
  const curve = (f: NonNullable<typeof fit>) =>
    grid.map((x) => `${sx(x)},${sy(f.predict(x))}`).join(" ");
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragging.current === null || !svg.current) return;
    const rect = svg.current.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 460,
      py = ((e.clientY - rect.top) / rect.height) * 290;
    const x = clamp((px - 45) / 39 - 5, -5, 5),
      y = clamp((255 - py) / 11 - 8, -8, 12);
    const id = dragging.current;
    setPoints((p) => p.map((v) => (v.id === id ? { ...v, x, y } : v)));
  };
  const add = (outlier: boolean) => {
    const id = next.current++;
    setPoints((p) => [
      ...p,
      {
        id,
        x: outlier ? 3 : Math.sin(id * 1.7) * 3,
        y: outlier ? 11 : Math.cos(id * 1.3) * 2 + 1,
      },
    ]);
    setSelected(id);
  };
  return (
    <section
      className="research-card"
      aria-label="Linear regression laboratory"
    >
      <div className="studio-heading">
        <div>
          <div className="research-kicker">MODEL SANDBOX</div>
          <h2>Linear Regression Laboratory</h2>
          <p>
            Drag observations to explore least squares and ridge on synthetic
            data.
          </p>
        </div>
        <button
          onClick={() => {
            setPoints(SAMPLE);
            next.current = 24;
            setSelected(null);
            setWindow(24);
          }}
        >
          Reset observations
        </button>
      </div>
      <div className="studio-layout">
        <div className="studio-controls">
          <div className="studio-actions">
            <button onClick={() => add(false)}>Add observation</button>
            <button onClick={() => add(true)}>Add outlier</button>
            <button
              disabled={selected === null || points.length <= 6}
              onClick={() => {
                setPoints((p) => p.filter((v) => v.id !== selected));
                setSelected(null);
              }}
            >
              Remove selected
            </button>
          </div>
          <label className="studio-field">
            Fit method
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as "OLS" | "Ridge")}
            >
              <option>OLS</option>
              <option>Ridge</option>
            </select>
          </label>
          <label className="studio-field">
            Training window · {window} observations
            <input
              type="range"
              min="6"
              max={Math.max(6, points.length)}
              value={Math.min(window, points.length)}
              onChange={(e) => setWindow(+e.target.value)}
            />
          </label>
          <label className="studio-field">
            Ridge penalty · {penalty.toFixed(1)}
            <input
              type="range"
              min=".1"
              max="50"
              step=".1"
              value={penalty}
              onChange={(e) => setPenalty(+e.target.value)}
            />
          </label>
          {(
            [
              ["Quadratic feature", quadratic, setQuadratic],
              ["Compare OLS and ridge", compare, setCompare],
              ["Residuals", residuals, setResiduals],
              ["Squared errors", squares, setSquares],
              ["OLS confidence band", band, setBand],
              ["Training and test colors", split, setSplit],
            ] as [string, boolean, (v: boolean) => void][]
          ).map(([label, val, set]) => (
            <label key={label} className="studio-field">
              <span>
                <input
                  type="checkbox"
                  checked={val}
                  onChange={(e) => set(e.target.checked)}
                />{" "}
                {label}
              </span>
            </label>
          ))}
        </div>
        <div className="studio-main">
          <svg
            ref={svg}
            viewBox="0 0 460 290"
            role="img"
            aria-label="Draggable regression observations and fitted lines"
            style={{ width: "100%", touchAction: "none" }}
            onPointerMove={move}
            onPointerUp={() => {
              dragging.current = null;
            }}
            onPointerCancel={() => {
              dragging.current = null;
            }}
          >
            <defs>
              <clipPath id="regression-clip">
                <rect x="45" y="35" width="390" height="220" />
              </clipPath>
            </defs>
            {[-8, -4, 0, 4, 8, 12].map((y) => (
              <g key={y}>
                <line
                  x1="45"
                  x2="435"
                  y1={sy(y)}
                  y2={sy(y)}
                  stroke="var(--border)"
                />
                <text
                  x="36"
                  y={sy(y) + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="var(--muted)"
                >
                  {y}
                </text>
              </g>
            ))}
            {[-5, 0, 5].map((x) => (
              <text
                key={x}
                x={sx(x)}
                y="275"
                textAnchor="middle"
                fontSize="11"
                fill="var(--muted)"
              >
                {x}
              </text>
            ))}
            <g clipPath="url(#regression-clip)">
              {band && ols && ols.band(0) !== null && (
                <polygon
                  fill="#a57512"
                  opacity=".17"
                  points={[
                    ...grid.map(
                      (x) =>
                        `${sx(x)},${sy(ols.predict(x) + (ols.band(x) || 0))}`,
                    ),
                    ...[...grid]
                      .reverse()
                      .map(
                        (x) =>
                          `${sx(x)},${sy(ols.predict(x) - (ols.band(x) || 0))}`,
                      ),
                  ].join(" ")}
                />
              )}
              {fit &&
                fit.train.map((p) => (
                  <g key={p.id}>
                    {residuals && (
                      <line
                        x1={sx(p.x)}
                        x2={sx(p.x)}
                        y1={sy(p.y)}
                        y2={sy(fit.predict(p.x))}
                        stroke="#c06332"
                        strokeDasharray="3 2"
                      />
                    )}
                    {squares && (
                      <rect
                        x={sx(p.x)}
                        y={Math.min(sy(p.y), sy(fit.predict(p.x)))}
                        width={Math.abs(sy(p.y) - sy(fit.predict(p.x)))}
                        height={Math.abs(sy(p.y) - sy(fit.predict(p.x)))}
                        fill="#c06332"
                        opacity=".12"
                      />
                    )}
                  </g>
                ))}
              {compare && ols && (
                <polyline
                  points={curve(ols)}
                  fill="none"
                  stroke="#a57512"
                  strokeWidth={method === "OLS" ? 3 : 1.6}
                />
              )}
              {compare && ridge && (
                <polyline
                  points={curve(ridge)}
                  fill="none"
                  stroke="#6476a6"
                  strokeWidth={method === "Ridge" ? 3 : 1.6}
                  strokeDasharray={method === "Ridge" ? undefined : "5 3"}
                />
              )}
              {!compare && fit && (
                <polyline
                  points={curve(fit)}
                  fill="none"
                  stroke="#a57512"
                  strokeWidth="3"
                />
              )}
              {points.map((p) => (
                <circle
                  key={p.id}
                  cx={sx(p.x)}
                  cy={sy(p.y)}
                  r={selected === p.id ? 6 : 4.5}
                  fill={
                    split
                      ? trainIds.has(p.id)
                        ? "#a57512"
                        : testIds.has(p.id)
                          ? "#6476a6"
                          : "#94a3b8"
                      : "#a57512"
                  }
                  stroke="var(--card)"
                  strokeWidth="1.5"
                  style={{ cursor: "grab" }}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    dragging.current = p.id;
                    setSelected(p.id);
                    svg.current?.setPointerCapture(e.pointerId);
                  }}
                />
              ))}
            </g>
          </svg>
          {!fit && (
            <p role="alert">
              The selected observations do not identify this model. Change
              points or use ridge.
            </p>
          )}
          {fit && (
            <>
              <p>
                Coefficients ·{" "}
                {fit.coefficients
                  .map((v, i) => `β${i} = ${fmt(v)}`)
                  .join(" · ")}
              </p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th>Training R²</th>
                      <th>Training RMSE</th>
                      <th>Test RMSE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ["OLS", ols],
                        ["Ridge", ridge],
                      ] as const
                    )
                      .filter(([name]) => compare || name === method)
                      .map(([name, f]) => (
                        <tr key={name}>
                          <td>{name}</td>
                          <td>{fmt(f?.r2)}</td>
                          <td>{fmt(f?.trainRmse)}</td>
                          <td>{fmt(f?.testRmse)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
      <details className="studio-explanation">
        <summary>Method and limitations</summary>
        <p>
          The most recent observations are split chronologically into 80%
          training and 20% testing. Ridge penalizes non-intercept coefficients.
          The OLS band is an approximate 95% confidence interval for the fitted
          mean under independent, constant-variance errors. It is unavailable
          for ridge. Gold points are training, blue points are testing, and gray
          points fall outside the window.
        </p>
      </details>
    </section>
  );
}
