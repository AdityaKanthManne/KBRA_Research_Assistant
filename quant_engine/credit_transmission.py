"""Deterministic reference calculations for the browser research case."""
from math import isfinite

PRINCIPALS = (350_000_000, 75_000_000, 50_000_000, 25_000_000)


def expected_loss(pd, lgd, ead):
    if not all(isfinite(x) for x in (pd, lgd, ead)) or not (
        0 <= pd <= 1 and 0 <= lgd <= 1 and ead >= 0
    ):
        raise ValueError("Invalid expected loss inputs")
    return pd * lgd * ead


def allocate_loss(loss, principals=PRINCIPALS):
    if not isfinite(loss) or loss < 0 or any(not isfinite(p) or p < 0 for p in principals):
        raise ValueError("Invalid capital loss inputs")
    result = [0.0] * len(principals)
    for i in range(len(principals) - 1, -1, -1):
        result[i] = min(principals[i], loss)
        loss -= result[i]
    return result


def monthly_hazard(annual):
    if not isfinite(annual) or not 0 <= annual <= 1:
        raise ValueError("Invalid annual rate")
    return 1 - (1 - annual) ** (1 / 12)


def classification(tp, tn, fp, fn, fn_cost=5, fp_cost=1):
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    return {
        "accuracy": (tp + tn) / (tp + tn + fp + fn),
        "precision": precision,
        "recall": recall,
        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0,
        "cost": fn_cost * fn + fp_cost * fp,
    }
