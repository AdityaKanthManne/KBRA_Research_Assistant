import hashlib
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import r2_score, mean_squared_error

from scripts.research_mortgage_macro import DATA, OUT, FEATURES, features, load_quarterly, fit_selected


def test_lagged_features_do_not_use_target_quarter():
    raw = load_quarterly()
    before = features(raw)
    quarter = pd.Period("2018Q2")
    changed = raw.copy()
    changed.loc[quarter, :] = 999
    after = features(changed)
    np.testing.assert_allclose(before.loc[quarter, FEATURES], after.loc[quarter, FEATURES])


def test_frozen_holdout_metrics_and_provenance():
    study = json.loads(OUT.read_text())
    for name, source in study["sources"].items():
        assert hashlib.sha256((DATA / f"{name}.csv").read_bytes()).hexdigest() == source["sha256"]
    rows = study["predictions"]
    y = np.array([r["observed"] for r in rows])
    for name in ("autoregressive", "macro", "persistence"):
        p = np.array([r[name] for r in rows])
        assert r2_score(y, p) == pytest.approx(study["metrics"][name]["r2"])
    ar = np.array([r["autoregressive"] for r in rows])
    macro = np.array([r["macro"] for r in rows])
    assert mean_squared_error(y, ar) - mean_squared_error(y, macro) == pytest.approx(study["mseImprovement"])
    assert len(rows) == study["periods"]["test"]["n"]


def test_selection_uses_validation_only():
    data = features(load_quarterly())
    train, validation = data.iloc[:84], data.iloc[84:112]
    assert fit_selected(train, validation, FEATURES) in (0.1, 1.0, 10.0, 100.0)


import pytest
