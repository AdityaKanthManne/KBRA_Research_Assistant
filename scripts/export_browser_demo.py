"""Prepare owned synthetic inputs and independent Python reference results for Pages."""

import json
from pathlib import Path

from data.demo.generate import COMPANIES, facts, loans, prices
from quant_engine.models import construct_targets, credit_train, forecast


def main():
    histories = loans()
    labels, excluded = construct_targets(histories)
    dataset = {
        "version": "synthetic-browser-v1",
        "companies": [
            {
                **c,
                "facts": facts(c["ticker"]),
                "prices": prices(c["ticker"]),
                "source": "synthetic-v1",
                "as_of": "2025-12-31",
                "period": "annual",
            }
            for c in COMPANIES
        ],
        "loans": labels.to_dict(orient="records"),
        "excluded": excluded,
        "credit_reference": credit_train(histories),
        "forecast_reference": forecast(prices()),
    }
    output = Path("frontend/public/demo/dataset.json")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(dataset, separators=(",", ":"), allow_nan=False))
    print(f"Exported synthetic fixtures and Python reference metrics: {output}")


if __name__ == "__main__":
    main()
