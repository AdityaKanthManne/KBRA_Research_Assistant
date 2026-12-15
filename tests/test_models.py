import numpy as np
import pandas as pd
import pytest

from data.demo.generate import loans, prices
from quant_engine.models import (
    construct_targets,
    credit_train,
    expected_loss,
    forecast,
    ratio,
    simulate,
)


@pytest.mark.parametrize(
    "pd_,lgd,ead,expected",
    [
        (0.04, 0.4, 1e6, 16000),
        (0.07, 0.5, 1e6, 35000),
        (0.12, 0.6, 1e6, 72000),
        (0, 1, 100, 0),
        (1, 1, 100, 100),
    ],
)
def test_expected_loss_known_values(pd_, lgd, ead, expected):
    assert expected_loss(pd_, lgd, ead) == pytest.approx(expected)


@pytest.mark.parametrize(
    "args",
    [(-0.1, 0.4, 100), (0.1, 1.1, 100), (0.1, 0.4, -100), (float("nan"), 0.4, 100)],
)
def test_expected_loss_invalid(args):
    with pytest.raises(ValueError):
        expected_loss(*args)


def test_ratio_undefined():
    assert ratio(10, 0) is None
    assert ratio(None, 5) is None
    assert ratio(10, -1) is None
    assert ratio(10, 5) == 2


def test_simulation_reproducibility_and_zero_volatility():
    a = simulate(paths=100, days=10)
    assert a == simulate(paths=100, days=10)
    assert 0 <= a["metrics"]["probability_below_initial"] <= 1
    b = simulate(initial=100, drift=0.06, volatility=0, days=252, paths=100)
    assert b["metrics"]["terminal_median"] == pytest.approx(100 * np.exp(0.06))
    assert b["metrics"]["terminal_p05"] == b["metrics"]["terminal_p95"]
    with pytest.raises(ValueError):
        simulate(paths=10001)


def test_forecast_purges_horizon_and_naive_identity():
    rows = prices()
    f = forecast(rows, horizon=10, model="naive")
    assert f["training_period"][1] < f["holdout_period"][0]
    assert f["metrics"]["mae_usd"] == f["metrics"]["baseline_mae_usd"]
    assert f["forecast_price"] == rows[-1]["close"]
    dates = pd.to_datetime([r["date"] for r in rows])
    for r in f["evaluation"]:
        i = list(dates).index(pd.Timestamp(r["date"]))
        assert r["predicted"] == rows[i - 10]["close"]
    duplicate = rows + [rows[-1]]
    with pytest.raises(ValueError):
        forecast(duplicate)


def history(loan_id="A", months=12, event=None, prepay=None):
    rows = []
    for m in range(months + 1):
        rows.append(
            {
                "loan_id": loan_id,
                "baseline_date": "2020-01-01",
                "observation_date": str(
                    (pd.Timestamp("2020-01-01") + pd.DateOffset(months=m)).date()
                ),
                "ltv": 80,
                "dti": 35,
                "credit_score": 700,
                "loan_age": 12,
                "interest_rate": 5,
                "delinquency_days": 90 if event == m else 0,
                "prepaid": prepay == m,
            }
        )
    return rows


def test_target_censoring_and_baseline_features():
    rows = (
        history("A")
        + history("B", months=6)
        + history("C", months=5, event=5)
        + history("D", months=4, prepay=4)
    )
    rows[-1]["credit_score"] = (
        200  # Future performance features cannot replace baseline.
    )
    df, excluded = construct_targets(pd.DataFrame(rows))
    assert dict(zip(df.loan_id, df.target)) == {"A": 0, "C": 1}
    assert excluded == {"ineligible": 0, "incomplete": 1, "prepaid": 1}
    assert (df.credit_score == 700).all()
    duplicated = pd.DataFrame(rows + [rows[0]])
    assert len(construct_targets(duplicated)[0]) == 2
    conflict = {**rows[0], "credit_score": 650}
    with pytest.raises(ValueError):
        construct_targets(pd.DataFrame(rows + [conflict]))


def test_prepaid_before_event_is_censored():
    df, excluded = construct_targets(pd.DataFrame(history("A", event=8, prepay=3)))
    assert df.empty and excluded["prepaid"] == 1


def test_credit_temporal_evaluation_and_probabilities():
    r = credit_train(loans(n=900))
    m = r["metrics"]
    assert 0 <= m["roc_auc"] <= 1
    assert 0 <= m["brier_score"] <= 1
    assert 0 <= m["mean_event_probability"] <= 1
    assert r["training_period"][1] < r["holdout_period"][0]
    assert all(
        0 <= v[k] <= 1 for v in r["calibration"] for k in ("predicted", "observed")
    )
    assert len(r["coefficients"]) == 5
