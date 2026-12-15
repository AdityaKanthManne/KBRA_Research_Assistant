"""Explicit providers. Live errors are never silently relabeled as live demo values."""

import csv
import os
import re
import threading
import time
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Protocol

import httpx


class ProviderError(ValueError):
    pass


class MarketDataProvider(Protocol):
    def get_daily_prices(self, symbol: str, start: str, end: str) -> list[dict]: ...


class JSONClient:
    _lock = threading.Lock()
    _last = 0.0

    def __init__(self, user_agent="CreditResearchWorkbench"):
        self.user_agent = user_agent
        self.cache = {}

    def get(self, url, params=None):
        key = (url, tuple(sorted((params or {}).items())))
        now = time.monotonic()
        if key in self.cache and now - self.cache[key][0] < 3600:
            return self.cache[key][1]
        for attempt in range(3):
            with self._lock:
                time.sleep(max(0, 0.25 - (time.monotonic() - JSONClient._last)))
                JSONClient._last = time.monotonic()
            try:
                response = httpx.get(
                    url,
                    params=params,
                    headers={"User-Agent": self.user_agent},
                    timeout=20,
                )
                if response.status_code in (429, 500, 502, 503):
                    time.sleep(0.5 * 2**attempt)
                    continue
                response.raise_for_status()
                value = response.json()
                self.cache[key] = (time.monotonic(), value)
                return value
            except (httpx.HTTPError, ValueError):
                if attempt == 2:
                    raise ProviderError(
                        "Provider unavailable or invalid response. Retry later or explicitly select synthetic demo mode."
                    ) from None
        raise ProviderError("Provider rate limit or service outage. Retry later.")


CONCEPTS = {
    "revenue": [
        "RevenueFromContractWithCustomerExcludingAssessedTax",
        "Revenues",
        "SalesRevenueNet",
    ],
    "net_income": ["NetIncomeLoss"],
    "operating_income": ["OperatingIncomeLoss"],
    "assets": ["Assets"],
    "liabilities": ["Liabilities"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "debt": ["LongTermDebtCurrent", "LongTermDebtNoncurrent"],
    "operating_cash_flow": ["NetCashProvidedByUsedInOperatingActivities"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment"],
    "interest_expense": ["InterestExpense"],
    "current_assets": ["AssetsCurrent"],
    "current_liabilities": ["LiabilitiesCurrent"],
}


def normalize_sec(payload, as_of, period="annual"):
    """Filter availability first, then prefer latest restatement and concept priority.

    Debt deliberately unavailable: additive taxonomy components require issuer-specific reconciliation.
    """
    cutoff = date.fromisoformat(as_of)
    rows = []
    cik = str(payload["cik"])
    taxonomy = payload.get("facts", {}).get("us-gaap", {})
    for metric, aliases in CONCEPTS.items():
        if metric == "debt":
            continue
        candidates = []
        for priority, concept in enumerate(aliases):
            for unit, observations in (
                taxonomy.get(concept, {}).get("units", {}).items()
            ):
                if unit != "USD":
                    continue
                for o in observations:
                    if (
                        not o.get("filed")
                        or date.fromisoformat(o["filed"]) > cutoff
                        or o.get("form") not in ("10-K", "10-K/A", "10-Q", "10-Q/A")
                    ):
                        continue
                    duration = (
                        (
                            date.fromisoformat(o["end"])
                            - date.fromisoformat(o["start"])
                        ).days
                        if o.get("start")
                        else None
                    )
                    if duration is not None and not (
                        (330 <= duration <= 380)
                        if period == "annual"
                        else (70 <= duration <= 110)
                    ):
                        continue
                    # For instant values, annual view only takes 10-K; quarter view takes 10-Q.
                    if duration is None and not o["form"].startswith(
                        "10-K" if period == "annual" else "10-Q"
                    ):
                        continue
                    accession = o["accn"]
                    candidates.append(
                        {
                            "metric": metric,
                            "concept": concept,
                            "taxonomy": "us-gaap",
                            "value": o["val"],
                            "unit": unit,
                            "start": o.get("start"),
                            "end": o["end"],
                            "filed": o["filed"],
                            "form": o["form"],
                            "accession": accession,
                            "cik": cik,
                            "period": period,
                            "source_url": f"https://www.sec.gov/Archives/edgar/data/{int(cik)}/{accession.replace('-', '')}/",
                            "retrieved_at": datetime.now(UTC).isoformat(),
                            "source": "SEC EDGAR",
                            "priority": priority,
                        }
                    )
        selected = {}
        for row in sorted(
            candidates, key=lambda r: (r["filed"], -r["priority"], r["accession"])
        ):
            selected[row["end"]] = row
        for row in selected.values():
            row.pop("priority")
            rows.append(row)
    return sorted(rows, key=lambda r: (r["metric"], r["end"]))


class SECProvider:
    def __init__(self):
        ua = os.getenv("SEC_USER_AGENT", "")
        if "@" not in ua or "example.com" in ua:
            raise ProviderError(
                "Configure SEC_USER_AGENT with your real contact email before using live EDGAR."
            )
        self.client = JSONClient(ua)

    def search(self, query):
        data = self.client.get("https://www.sec.gov/files/company_tickers.json")
        return [
            {"ticker": r["ticker"], "name": r["title"], "cik": str(r["cik_str"])}
            for r in data.values()
            if query.lower() in (r["ticker"] + r["title"]).lower()
        ][:20]

    def facts(self, cik, as_of, period):
        if not re.fullmatch(r"\d{1,10}", cik):
            raise ProviderError("CIK must contain 1–10 digits.")
        raw = self.client.get(
            f"https://data.sec.gov/api/xbrl/companyfacts/CIK{int(cik):010d}.json"
        )
        return {
            "name": raw.get("entityName", cik),
            "cik": cik,
            "facts": normalize_sec(raw, as_of, period),
        }


class AlphaVantageProvider:
    def __init__(self):
        self.key = os.getenv("ALPHA_VANTAGE_API_KEY")
        self.client = JSONClient()

    def get_daily_prices(self, symbol, start, end):
        if not self.key:
            raise ProviderError(
                "Set ALPHA_VANTAGE_API_KEY for live prices. Daily adjusted data requires a suitable premium plan."
            )
        raw = self.client.get(
            "https://www.alphavantage.co/query",
            {
                "function": "TIME_SERIES_DAILY",
                "symbol": symbol,
                "apikey": self.key,
                "outputsize": "compact",
            },
        )
        series = raw.get("Time Series (Daily)")
        if not series:
            raise ProviderError(
                "Market provider returned no price series; quota, symbol, or entitlement may be unavailable."
            )
        return [
            {
                "date": d,
                "open": float(v["1. open"]),
                "high": float(v["2. high"]),
                "low": float(v["3. low"]),
                "close": float(v["4. close"]),
                "volume": int(v["5. volume"]),
                "source": "Alpha Vantage",
                "adjustment": "unadjusted; not total returns",
            }
            for d, v in sorted(series.items())
            if start <= d <= end
        ]


class LocalCSVProvider:
    def __init__(self, directory):
        self.directory = Path(directory).resolve()

    def get_daily_prices(self, symbol, start, end):
        if not re.fullmatch(r"[A-Z0-9.-]{1,12}", symbol):
            raise ProviderError("Invalid symbol")
        with (self.directory / f"{symbol}.csv").open() as f:
            rows = list(csv.DictReader(f))
        if len({r["date"] for r in rows}) != len(rows):
            raise ProviderError("Duplicate price dates")
        return [
            {
                **r,
                "close": float(r["close"]),
                "source": "local CSV; user-supplied",
                "adjustment": r.get("adjustment", "unknown"),
            }
            for r in sorted(rows, key=lambda r: r["date"])
            if start <= r["date"] <= end
        ]


class FREDProvider:
    def __init__(self):
        self.client = JSONClient()

    def observations(self, series_id):
        key = os.getenv("FRED_API_KEY")
        if not key:
            raise ProviderError("Set FRED_API_KEY for economic data.")
        raw = self.client.get(
            "https://api.stlouisfed.org/fred/series/observations",
            {"series_id": series_id, "api_key": key, "file_type": "json"},
        )
        return [
            {
                "date": r["date"],
                "value": None if r["value"] == "." else float(r["value"]),
                "source": "FRED",
                "availability": "current vintage; not point-in-time",
            }
            for r in raw.get("observations", [])
        ]
