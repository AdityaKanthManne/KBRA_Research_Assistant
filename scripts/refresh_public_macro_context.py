"""Refresh source-attributed, unauthenticated macro context for the static lab."""
import csv
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
BLS = "https://api.bls.gov/publicAPI/v1/timeseries/data/LNS14000000"
FHFA = "https://www.fhfa.gov/hpi/download/quarterly_datasets/hpi_at_us_and_census.csv"


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "IndependentResearchWorkbench/1.0"}), timeout=30) as response:
        return response.read().decode("utf-8-sig")


def main():
    bls = json.loads(fetch(BLS))
    if bls["status"] != "REQUEST_SUCCEEDED":
        raise ValueError("BLS request failed")
    observations = [x for x in bls["Results"]["series"][0]["data"]
                    if x["period"].startswith("M") and x["period"] != "M13"]
    latest = max(observations, key=lambda x: (x["year"], x["period"]))
    quarters = {(int(y), int(q)): float(v) for region, y, q, v in csv.reader(io.StringIO(fetch(FHFA)))
                if region == "USA"}
    year, quarter = max(quarters)
    annual = (quarters[year, quarter] / quarters[year - 1, quarter] - 1) * 100
    data = {
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "unemployment": {"value": float(latest["value"]),
                         "period": latest["year"] + "-" + latest["period"][1:],
                         "source": BLS, "name": "BLS civilian unemployment rate, seasonally adjusted"},
        "housing": {"value": round(annual, 3), "period": f"{year} Q{quarter}",
                    "source": FHFA, "name": "FHFA US all-transactions HPI, year-over-year change"},
    }
    target = ROOT / "frontend/lib/public-macro-snapshot.json"
    target.write_text(json.dumps(data, indent=2) + "\n")
    print(target)


if __name__ == "__main__":
    main()
