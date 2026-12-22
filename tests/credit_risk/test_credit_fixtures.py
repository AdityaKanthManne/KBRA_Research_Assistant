import json
from pathlib import Path

import pytest

from quant_engine.credit_transmission import allocate_loss, classification, expected_loss, monthly_hazard

FIXTURES = json.loads((Path(__file__).parents[2] / "research/datasets/credit-fixtures.json").read_text())


@pytest.mark.parametrize("case", FIXTURES["expectedLoss"])
def test_expected_loss(case):
    assert expected_loss(case["pd"], case["lgd"], case["ead"]) == pytest.approx(case["expected"])


@pytest.mark.parametrize("case", FIXTURES["tranches"])
def test_loss_allocation(case):
    assert allocate_loss(case["loss"]) == pytest.approx(case["expected"])


def test_classification_and_hazard():
    c = FIXTURES["classification"]
    m = classification(c["tp"], c["tn"], c["fp"], c["fn"], c["fnCost"], c["fpCost"])
    assert m["cost"] == c["cost"]
    assert m["accuracy"] == pytest.approx(455 / 502)
    assert m["recall"] == pytest.approx(3 / 46)
    assert m["f1"] == pytest.approx(6 / 53)
    assert (1 - monthly_hazard(.03)) ** 12 == pytest.approx(.97)
