"""Refresh public ALFRED vintage CSV snapshots without exposing API keys."""
import csv
import io
import json
import subprocess
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "frontend/public/data/macro"
SERIES = ("FEDFUNDS", "CPIAUCSL", "UNRATE", "DGS10", "T10Y2Y")


def parse_series(text, series):
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff")))
    fields = reader.fieldnames or []
    column = next((f for f in fields if f == series or f.startswith(series + "_")), None)
    if "observation_date" not in fields or not column:
        raise ValueError("Unexpected ALFRED CSV header")
    vintage = column.removeprefix(series + "_")
    if len(vintage) == 8 and vintage.isdigit():
        vintage = f"{vintage[:4]}-{vintage[4:6]}-{vintage[6:]}"
    rows = []
    for r in reader:
        try:
            day = date.fromisoformat(r["observation_date"]).isoformat()
            value = float(r[column])
            if value == value and abs(value) < 1e10:
                rows.append({"date": day, "value": value, "source": "ALFRED",
                             "vintage": vintage, "availability": "published vintage"})
        except (ValueError, TypeError, KeyError):
            continue
    if len(rows) < 20:
        raise ValueError("Incomplete ALFRED series")
    return rows


def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    for series in SERIES:
        try:
            result = subprocess.run(
                ["curl", "-fLsS", "--max-time", "30", "--retry", "1",
                 "https://alfred.stlouisfed.org/graph/alfredgraph.csv?id=" + series],
                check=True, capture_output=True, text=True,
            )
            rows = parse_series(result.stdout, series)
            (ROOT / (series + ".json")).write_text(json.dumps(rows, separators=(",", ":")))
            print(series, len(rows), "observations")
        except (subprocess.SubprocessError, ValueError) as e:
            print(series, "refresh skipped:", type(e).__name__)


if __name__ == "__main__":
    main()
