"""Recreate shareable example artifacts from a real saved illustrative run.

Run from repository root: python -m reports.examples.generate
"""

import json
from pathlib import Path

from backend.app import store
from quant_engine.models import expected_loss
from reports.renderers.report import html_report, pdf_report


def main():
    store.migrate()
    scenarios = [
        {
            "name": name,
            "pd": pd,
            "lgd": lgd,
            "ead": 1_000_000,
            "expected_loss": expected_loss(pd, lgd, 1_000_000),
        }
        for name, pd, lgd in [
            ("Base", 0.04, 0.4),
            ("Adverse", 0.07, 0.5),
            ("Severe", 0.12, 0.6),
        ]
    ]
    config = {
        "scenarios": [
            {k: v for k, v in s.items() if k != "expected_loss"} for s in scenarios
        ]
    }
    run = store.save_run(
        "expected_loss",
        config,
        config,
        {
            "scenarios": scenarios,
            "metrics": {
                s["name"] + " expected loss USD": s["expected_loss"] for s in scenarios
            },
            "target": "12-month expected loss under separately assumed default probability and loss severity",
            "limitations": [
                "Illustrative assumptions, not an inferred default forecast.",
                "Delinquency event model is not used as PD. No discounting or recovery timing.",
            ],
        },
        0,
    )
    output = Path(__file__).parent
    (output / "stress-research-note.pdf").write_bytes(pdf_report(run))
    (output / "stress-research-note.html").write_text(html_report(run))
    (output / "stress-run.json").write_text(json.dumps(run, indent=2))
    print(run["id"])


if __name__ == "__main__":
    main()
