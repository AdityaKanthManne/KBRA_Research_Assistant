"""Owned synthetic fixtures, deterministic and explicitly unrelated to real issuers."""

import numpy as np
import pandas as pd

COMPANIES = [
    {
        "ticker": "DEMO",
        "cik": "demo",
        "name": "Northstar Industrial Co.",
        "sector": "Industrials",
    },
    {
        "ticker": "HARB",
        "cik": "harb",
        "name": "Harbor Technologies",
        "sector": "Technology",
    },
    {
        "ticker": "CEDR",
        "cik": "cedr",
        "name": "Cedar Consumer Group",
        "sector": "Consumer staples",
    },
]


def prices(symbol="DEMO"):
    seed = {"DEMO": 42, "HARB": 43, "CEDR": 44}.get(symbol)
    if seed is None:
        raise ValueError("Unknown synthetic company")
    rng = np.random.default_rng(seed)
    dates = pd.bdate_range("2021-01-04", "2025-12-31")
    values = 100 * np.exp(np.cumsum(rng.normal(0.00025, 0.013, len(dates))))
    return [
        {
            "date": str(d.date()),
            "close": float(v),
            "volume": int(rng.integers(100000, 900000)),
            "source": "synthetic-v1",
            "adjustment": "synthetic; no corporate actions",
        }
        for d, v in zip(dates, values)
    ]


def facts(symbol="DEMO"):
    factor = {"DEMO": 1, "HARB": 0.7, "CEDR": 1.3}[symbol]
    rows = []
    concepts = {
        "revenue": [820, 895, 932, 1004, 1080],
        "operating_income": [114, 125, 119, 130, 143],
        "net_income": [70, 77, 69, 80, 91],
        "assets": [1200, 1260, 1330, 1410, 1490],
        "liabilities": [680, 700, 740, 780, 810],
        "cash": [110, 124, 131, 148, 160],
        "debt": [420, 432, 455, 466, 480],
        "operating_cash_flow": [130, 141, 136, 155, 171],
        "capex": [48, 53, 58, 61, 65],
        "interest_expense": [21, 24, 28, 31, 33],
        "current_assets": [390, 405, 420, 450, 477],
        "current_liabilities": [220, 234, 248, 260, 271],
    }
    for concept, values in concepts.items():
        for year, value in zip(range(2020, 2025), values):
            rows.append(
                {
                    "metric": concept,
                    "concept": concept,
                    "taxonomy": "synthetic",
                    "value": value * factor * 1e6,
                    "unit": "USD",
                    "start": None
                    if concept
                    in {
                        "assets",
                        "liabilities",
                        "cash",
                        "debt",
                        "current_assets",
                        "current_liabilities",
                    }
                    else f"{year}-01-01",
                    "end": f"{year}-12-31",
                    "filed": f"{year + 1}-02-20",
                    "form": "DEMO",
                    "accession": f"synthetic-{symbol}-{year}",
                    "cik": symbol.lower(),
                    "source_url": None,
                    "retrieved_at": "2026-12-15T00:00:00Z",
                    "source": "synthetic-v1",
                    "period": "annual",
                }
            )
    return rows


def loans(seed=42, n=1800):
    """One baseline per unique loan, followed by monthly status observations."""
    rng = np.random.default_rng(seed)
    baseline = pd.date_range("2015-01-01", "2023-12-01", freq="MS")
    records = []
    for i in range(n):
        date = baseline[i % len(baseline)]
        ltv = float(np.clip(rng.normal(78, 13), 30, 110))
        dti = float(np.clip(rng.normal(33, 10), 5, 65))
        score = float(np.clip(rng.normal(710, 55), 500, 850))
        age, rate = int(rng.integers(1, 60)), float(rng.uniform(2.5, 8))
        prob = 1 / (
            1
            + np.exp(
                -(
                    -2.5
                    + 0.035 * (ltv - 80)
                    + 0.035 * (dti - 35)
                    - 0.018 * (score - 700)
                    + 0.12 * (rate - 5)
                )
            )
        )
        event = int(rng.integers(1, 13)) if rng.random() < prob else 99
        prepay = int(rng.integers(1, 13)) if rng.random() < 0.09 else 99
        follow = int(rng.integers(3, 12)) if rng.random() < 0.05 else 12
        features = {
            "loan_id": f"S{i:06}",
            "baseline_date": str(date.date()),
            "ltv": ltv,
            "dti": dti,
            "credit_score": score,
            "loan_age": age,
            "interest_rate": rate,
        }
        for month in range(min(event, prepay, follow) + 1):
            records.append(
                {
                    **features,
                    "observation_date": str(
                        (date + pd.DateOffset(months=month)).date()
                    ),
                    "delinquency_days": 90 if month == event else 0,
                    "prepaid": month == prepay,
                }
            )
    return pd.DataFrame(records)
