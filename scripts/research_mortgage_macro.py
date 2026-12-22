"""Retrospective US bank mortgage delinquency forecasting study.

Run from the repository root with the project Python environment.
The checked-in FRED CSVs are frozen inputs. --refresh replaces them.
"""
import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "research/datasets/macro-mortgage"
OUT = ROOT / "frontend/lib/mortgage-macro-study.json"
SERIES = ("DRSFRMACBS", "UNRATE", "USSTHPI")
FEATURES = ["delinquency_lag", "delinquency_change_lag", "unemployment_change_yoy_lag", "house_price_growth_yoy_lag"]
ALPHAS = (0.1, 1.0, 10.0, 100.0)


def load_quarterly():
    series = {}
    for name in SERIES:
        frame = pd.read_csv(DATA / f"{name}.csv", parse_dates=["observation_date"])
        if frame.observation_date.duplicated().any():
            raise ValueError(f"Duplicate dates in {name}")
        frame[name] = pd.to_numeric(frame[name], errors="coerce")
        frame["quarter"] = frame.observation_date.dt.to_period("Q")
        groups = frame.groupby("quarter")[name]
        values = groups.mean()
        if name == "UNRATE":
            values = values[groups.count() == 3]
        series[name] = values
    return pd.DataFrame(series).sort_index()


def features(raw):
    q = raw.copy()
    y, u, h = q.DRSFRMACBS, q.UNRATE, q.USSTHPI
    q["target"] = y
    q[FEATURES[0]] = y.shift(1)
    q[FEATURES[1]] = (y - y.shift(1)).shift(1)
    q[FEATURES[2]] = (u - u.shift(4)).shift(1)
    q[FEATURES[3]] = (100 * (h / h.shift(4) - 1)).shift(1)
    # Require a continuous quarterly index before applying row shifts.
    return q[["target", *FEATURES]].dropna()


def fit_selected(train, validation, columns):
    scores = {}
    for alpha in ALPHAS:
        model = make_pipeline(StandardScaler(), Ridge(alpha=alpha))
        model.fit(train[columns], train.target)
        scores[alpha] = mean_squared_error(validation.target, model.predict(validation[columns]))
    return min(scores, key=scores.get)


def fit_model(data, columns, alpha):
    return make_pipeline(StandardScaler(), Ridge(alpha=alpha)).fit(data[columns], data.target)


def metrics(y, p):
    return {"r2": float(r2_score(y, p)), "mae": float(mean_absolute_error(y, p)),
            "rmse": float(np.sqrt(mean_squared_error(y, p)))}


def run():
    raw = load_quarterly()
    raw = raw.reindex(pd.period_range(raw.index.min(), raw.index.max(), freq="Q"))
    data = features(raw)
    n = len(data)
    a, b = int(n * .6), int(n * .8)
    train, validation, test = data.iloc[:a], data.iloc[a:b], data.iloc[b:]
    if min(len(train), len(validation), len(test)) < 20:
        raise ValueError("Insufficient observations")
    # Alpha selection uses validation only. Refit on all pre-test targets.
    result, predictions = {}, {}
    for name, cols in (("autoregressive", FEATURES[:2]), ("macro", FEATURES)):
        alpha = fit_selected(train, validation, cols)
        model = fit_model(data.iloc[:b], cols, alpha)
        pred = model.predict(test[cols])
        predictions[name] = pred
        scaler, ridge = model.steps[0][1], model.steps[1][1]
        result[name] = {"alpha": alpha, **metrics(test.target, pred),
                        "coefficients": dict(zip(cols, (ridge.coef_ / scaler.scale_).tolist())),
                        "intercept": float(ridge.intercept_ - np.dot(ridge.coef_ / scaler.scale_, scaler.mean_))}
    predictions["persistence"] = test[FEATURES[0]].to_numpy()
    result["persistence"] = metrics(test.target, predictions["persistence"])
    # Pre-specified single-signal ablations, each tuned on validation only.
    ablations = {}
    for name, cols in (("unemployment_only", FEATURES[:3]),
                       ("housing_only", [*FEATURES[:2], FEATURES[3]])):
        alpha = fit_selected(train, validation, cols)
        model = fit_model(data.iloc[:b], cols, alpha)
        ablations[name] = {"alpha": alpha, **metrics(test.target, model.predict(test[cols]))}
    regimes = {}
    for label, mask in (("2019Q3–2022Q4", test.index < pd.Period("2023Q1")),
                        ("2023Q1 onward", test.index >= pd.Period("2023Q1"))):
        if mask.sum() >= 4:
            regimes[label] = {"n": int(mask.sum()),
                              **{name: metrics(test.target[mask], p[mask]) for name, p in predictions.items()}}
    # Paired circular moving-block bootstrap of the fixed holdout predictions.
    rng = np.random.default_rng(42)
    y = test.target.to_numpy()
    improvement = (y - predictions["autoregressive"])**2 - (y - predictions["macro"])**2
    block = 4
    starts = rng.integers(0, len(y), size=(2000, int(np.ceil(len(y)/block))))
    indices = ((starts[..., None] + np.arange(block)) % len(y)).reshape(2000, -1)[:, :len(y)]
    ci = np.quantile(improvement[indices].mean(axis=1), [.025, .975])
    rows = [{"quarter": str(q), "observed": float(y[i]),
             **{name: float(p[i]) for name, p in predictions.items()}}
            for i, q in enumerate(test.index)]
    periods = {name: {"start": str(frame.index[0]), "end": str(frame.index[-1]), "n": len(frame)}
               for name, frame in (("train", train), ("validation", validation), ("test", test))}
    result = {
        "study": "US mortgage delinquency and macroeconomic signals",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "periods": periods, "metrics": result, "predictions": rows,
        "deltaR2": result["macro"]["r2"] - result["autoregressive"]["r2"],
        "mseImprovement": float(improvement.mean()),
        "mseImprovementCI95": ci.tolist(),
        "bootstrap": {"replicates": 2000, "blockQuarters": block, "seed": 42},
        "sources": {s: {"url": f"https://fred.stlouisfed.org/series/{s}",
                        "sha256": hashlib.sha256((DATA / f"{s}.csv").read_bytes()).hexdigest()}
                    for s in SERIES},
        "features": FEATURES,
        "ablations": ablations, "holdoutSubperiods": regimes,
        "excludedTargetQuarters": [str(q) for q in pd.period_range(data.index.min(), data.index.max(), freq="Q")
                                   if q not in data.index],
    }
    OUT.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
    print(json.dumps({k: result[k] for k in ("periods", "metrics", "deltaR2", "mseImprovementCI95")}, indent=2))


def refresh():
    DATA.mkdir(parents=True, exist_ok=True)
    for s in SERIES:
        with urlopen(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}", timeout=60) as response:
            (DATA / f"{s}.csv").write_bytes(response.read())


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    if args.refresh:
        refresh()
    run()
