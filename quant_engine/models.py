"""Framework-independent, reproducible numerical research models."""

import numpy as np
import pandas as pd
from sklearn.calibration import calibration_curve
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    brier_score_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["ltv", "dti", "credit_score", "loan_age", "interest_rate"]


def expected_loss(pd_, lgd, ead):
    if not all(np.isfinite(v) for v in (pd_, lgd, ead)) or not (
        0 <= pd_ <= 1 and 0 <= lgd <= 1 and 0 <= ead <= 1e12
    ):
        raise ValueError(
            "PD and LGD must be fractions in [0,1]; EAD must be between 0 and 1 trillion."
        )
    return float(pd_ * lgd * ead)


def ratio(numerator, denominator):
    if numerator is None or denominator is None or denominator <= 0:
        return None
    return float(numerator / denominator)


def forecast(rows, horizon=5, lookback=20, alpha=1.0, model="ridge"):
    if not 1 <= horizon <= 60 or not 5 <= lookback <= 120 or not 0 <= alpha <= 100:
        raise ValueError("Invalid forecast parameters")
    if model not in ("ridge", "naive"):
        raise ValueError("Unsupported forecast model")
    frame = pd.DataFrame(rows).sort_values("date")
    if (
        frame["date"].duplicated().any()
        or frame.close.isna().any()
        or (frame.close <= 0).any()
    ):
        raise ValueError("Prices must have unique dates and positive finite closes")
    close = frame.close.to_numpy(dtype=float)
    if not np.isfinite(close).all():
        raise ValueError("Non-finite prices")
    returns = pd.Series(close).pct_change()
    # Features only contain information observed at the origin's close.
    features = pd.DataFrame(
        {
            "return_1": returns,
            "momentum": pd.Series(close) / pd.Series(close).rolling(lookback).mean()
            - 1,
            "volatility": returns.rolling(lookback).std(),
        }
    ).to_numpy()
    origin = np.arange(lookback, len(close) - horizon)
    if len(origin) < 150:
        raise ValueError("At least 150 usable origins required")
    boundary = int(origin[int(len(origin) * 0.8)])
    train = origin[origin + horizon < boundary]  # Purge overlapping labels.
    test = origin[origin >= boundary][::horizon]  # Non-overlapping evaluation labels.
    engine = make_pipeline(StandardScaler(), Ridge(alpha=alpha))
    engine.fit(features[train], close[train + horizon] / close[train] - 1)
    pred_return = (
        engine.predict(features[test]) if model == "ridge" else np.zeros(len(test))
    )
    pred = close[test] * (1 + pred_return)
    actual = close[test + horizon]
    baseline = close[test]
    error = actual - pred
    last_return = float(engine.predict(features[[-1]])[0]) if model == "ridge" else 0.0
    return {
        "metrics": {
            "mae_usd": float(np.abs(error).mean()),
            "rmse_usd": float(np.sqrt((error**2).mean())),
            "baseline_mae_usd": float(np.abs(actual - baseline).mean()),
            "directional_accuracy": float(
                np.mean(np.sign(pred_return) == np.sign(actual / baseline - 1))
            ),
            "holdout_observations": len(test),
        },
        "forecast_price": float(close[-1] * (1 + last_return)),
        "last_price": float(close[-1]),
        "coefficients": dict(
            zip(["return_1", "momentum", "volatility"], map(float, engine[-1].coef_))
        )
        if model == "ridge"
        else {},
        "evaluation": [
            {
                "date": str(frame.iloc[t + horizon].date),
                "actual": float(a),
                "predicted": float(p),
                "baseline": float(b),
                "residual": float(a - p),
            }
            for t, a, p, b in zip(test, actual, pred, baseline)
        ],
        "training_period": [
            str(frame.iloc[train[0]].date),
            str(frame.iloc[train[-1] + horizon].date),
        ],
        "holdout_period": [
            str(frame.iloc[test[0]].date),
            str(frame.iloc[test[-1] + horizon].date),
        ],
        "feature_definitions": {
            "return_1": "close[t]/close[t-1]-1",
            "momentum": "close / trailing mean - 1",
            "volatility": "trailing daily return standard deviation",
        },
        "target": f"{horizon}-trading-day simple price return",
        "leakage_checks": [
            "Chronological split",
            "Purged training label overlap",
            "Non-overlapping holdout targets",
            "Scaler fitted to training only",
        ],
        "limitations": [
            "Single fixed chronological holdout; no hyperparameter tuning or walk-forward stability study.",
            "Synthetic prices do not establish investment performance.",
            "Point forecast is not a trading recommendation; no prediction interval estimated.",
        ],
    }


def simulate(initial=100.0, drift=0.06, volatility=0.22, days=90, paths=10000, seed=42):
    if not (
        0 < initial <= 1e7
        and -1 <= drift <= 1
        and 0 <= volatility <= 2
        and 1 <= days <= 252
        and 100 <= paths <= 10000
    ):
        raise ValueError("Invalid or excessive simulation parameters")
    rng = np.random.default_rng(seed)
    steps = (drift - 0.5 * volatility**2) / 252 + volatility / np.sqrt(
        252
    ) * rng.standard_normal((days, paths))
    values = np.vstack(
        [np.full(paths, initial), initial * np.exp(np.cumsum(steps, axis=0))]
    )
    q = np.percentile(values, [5, 25, 50, 75, 95], axis=1)
    terminal = values[-1]
    return {
        "metrics": {
            "terminal_p05": float(q[0, -1]),
            "terminal_p25": float(q[1, -1]),
            "terminal_median": float(q[2, -1]),
            "terminal_p75": float(q[3, -1]),
            "terminal_p95": float(q[4, -1]),
            "probability_below_initial": float((terminal < initial).mean()),
        },
        "bands": [
            {
                "day": i,
                **{
                    k: float(q[j, i])
                    for j, k in enumerate(["p05", "p25", "median", "p75", "p95"])
                },
            }
            for i in range(days + 1)
        ],
        "sample_paths": values[:, :12].T.tolist(),
        "target": "Terminal price under geometric Brownian motion",
        "feature_definitions": {
            "dt": "1/252 trading year",
            "drift": "annual arithmetic drift",
            "volatility": "annualized volatility",
        },
        "limitations": [
            "Assumed constant drift and volatility; no jumps or fat tails.",
            "Simulation percentiles are conditional model outcomes, not guarantees.",
            "No historical validation or predictive coverage claim is made for GBM.",
        ],
    }


def construct_targets(history):
    required = set(
        FEATURES
        + [
            "loan_id",
            "baseline_date",
            "observation_date",
            "delinquency_days",
            "prepaid",
        ]
    )
    if not required.issubset(history.columns):
        raise ValueError("Loan history missing required columns")
    h = history.drop_duplicates().copy()
    if h.duplicated(["loan_id", "observation_date"]).any():
        raise ValueError("Conflicting duplicate loan observations")
    result, excluded = [], {"ineligible": 0, "incomplete": 0, "prepaid": 0}
    for _, g in h.groupby("loan_id", sort=True):
        g = g.sort_values("observation_date")
        base = g.iloc[0]
        origin = pd.Timestamp(base.baseline_date)
        if (
            pd.Timestamp(base.observation_date) != origin
            or base.delinquency_days != 0
            or base.prepaid
        ):
            excluded["ineligible"] += 1
            continue
        end = origin + pd.DateOffset(months=12)
        future = g[
            (pd.to_datetime(g.observation_date) > origin)
            & (pd.to_datetime(g.observation_date) <= end)
        ]
        events = future[future.delinquency_days >= 90]
        prepaid = future[future.prepaid]
        if len(events) and (
            not len(prepaid)
            or events.iloc[0].observation_date <= prepaid.iloc[0].observation_date
        ):
            target = 1
        elif len(prepaid):
            excluded["prepaid"] += 1
            continue
        elif len(future) != 12 or pd.Timestamp(future.iloc[-1].observation_date) != end:
            excluded["incomplete"] += 1
            continue
        else:
            target = 0
        result.append(
            {
                **{k: base[k] for k in FEATURES + ["loan_id", "baseline_date"]},
                "outcome_end": str(end.date()),
                "target": target,
            }
        )
    return pd.DataFrame(result), excluded


def credit_train(history, regularization=1.0):
    if not 0.01 <= regularization <= 100:
        raise ValueError("Regularization C must be in [.01,100]")
    df, excluded = construct_targets(history)
    train = df[df.outcome_end < "2021-01-01"]
    test = df[(df.baseline_date >= "2021-01-01") & (df.baseline_date < "2024-01-01")]
    if (
        len(train) < 100
        or len(test) < 100
        or train.target.nunique() < 2
        or test.target.nunique() < 2
    ):
        raise ValueError("Insufficient temporal cohorts or event classes")
    engine = make_pipeline(
        SimpleImputer(strategy="median"),
        StandardScaler(),
        LogisticRegression(C=regularization, max_iter=1000, random_state=42),
    )
    engine.fit(train[FEATURES], train.target)
    p = engine.predict_proba(test[FEATURES])[:, 1]
    y = test.target.to_numpy()
    observed, predicted = calibration_curve(y, p, n_bins=8, strategy="quantile")
    return {
        "metrics": {
            "roc_auc": float(roc_auc_score(y, p)),
            "precision_at_0_5": float(precision_score(y, p >= 0.5, zero_division=0)),
            "recall_at_0_5": float(recall_score(y, p >= 0.5, zero_division=0)),
            "brier_score": float(brier_score_loss(y, p)),
            "mean_event_probability": float(p.mean()),
            "observed_event_rate": float(y.mean()),
            "training_loans": len(train),
            "evaluation_loans": len(test),
        },
        "calibration": [
            {"predicted": float(a), "observed": float(b)}
            for a, b in zip(predicted, observed)
        ],
        "coefficients": dict(zip(FEATURES, map(float, engine[-1].coef_[0]))),
        "intercept": float(engine[-1].intercept_[0]),
        "preprocessing": {
            "imputer_medians": engine[0].statistics_.tolist(),
            "scaler_mean": engine[1].mean_.tolist(),
            "scaler_scale": engine[1].scale_.tolist(),
        },
        "training_period": [
            str(train.baseline_date.min()),
            str(train.baseline_date.max()),
        ],
        "holdout_period": [
            str(test.baseline_date.min()),
            str(test.baseline_date.max()),
        ],
        "excluded": excluded,
        "cohorts": [
            {
                "year": str(year),
                "loans": len(g),
                "observed_event_rate": float(g.target.mean()),
            }
            for year, g in test.groupby(test.baseline_date.str[:4])
        ],
        "target": "First 90+ days delinquency within 12 months of a current baseline",
        "feature_definitions": {
            "ltv": "Baseline loan-to-value (%)",
            "dti": "Baseline debt-to-income (%)",
            "credit_score": "Baseline synthetic credit score",
            "loan_age": "Age at baseline (months)",
            "interest_rate": "Baseline rate (%)",
        },
        "leakage_checks": [
            "One baseline per unique loan",
            "Training outcomes end before evaluation begins",
            "Disjoint loans",
            "Baseline features only",
            "Training-only imputation and scaling",
        ],
        "limitations": [
            "Entirely synthetic loans; performance is not evidence of real-world predictive power.",
            "Prepayments are censored, which can introduce selection bias; competing risks are not modeled.",
            "Incomplete non-event follow-up excluded; positives retained once observed.",
            "Delinquency event probabilities must not be used as default probabilities.",
            "Coefficients are per training standard deviation; fixed 0.5 classification threshold.",
        ],
    }
