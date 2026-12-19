"""Live research endpoints. SEC contact identity is configured on the server."""

import re
import os
import csv
import io
from functools import lru_cache
from typing import Literal
from time import time
from datetime import date

import httpx
from fastapi import APIRouter, Query

from data.adapters.providers import FREDProvider, ProviderError, SECProvider, normalize_sec

router = APIRouter(prefix="/api/research")

TREASURY_URL = (
    "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/"
    "v1/accounting/od/treasury_securities_auctions_v2"
)


@lru_cache(maxsize=256)
def fixed_income_search(query: str, kind: str, cache_bucket: int):
    """Cache public searches briefly to reduce upstream rate-limit pressure."""
    results = []
    if kind in ("all", "treasury"):
        params = {"sort": "-record_date", "page[size]": "500",
                  "filter": f"record_date:lte:{date.today().isoformat()}"}
        if re.fullmatch(r"[A-Z0-9]{9}", query.upper()):
            params["filter"] += f",cusip:eq:{query.upper()}"
        try:
            response = httpx.get(TREASURY_URL, params=params, timeout=15)
            response.raise_for_status()
            seen = set()
            for row in response.json().get("data", []):
                cusip = row.get("cusip")
                label = " ".join(str(row.get(k) or "") for k in
                                 ("security_type", "security_term", "security_desc", "cusip"))
                if not cusip or cusip in seen:
                    continue
                if not all(word in ("treasury " + label).lower() for word in query.lower().split()):
                    continue
                seen.add(cusip)
                results.append({
                    "ticker": cusip, "name": "US Treasury " + label.strip(),
                    "cik": "", "type": "Treasury", "source": "US Treasury Fiscal Data",
                    "id": cusip, "source_url": "https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/",
                    "details": {k: row.get(k) for k in ("issue_date", "maturity_date", "interest_rate", "high_yield", "record_date")},
                })
                if len(results) >= 20:
                    break
        except (httpx.HTTPError, ValueError, TypeError):
            if kind == "treasury":
                raise ProviderError("US Treasury data is temporarily unavailable.") from None
    if kind in ("all", "corporate", "municipal", "government"):
        body = {"query": query}
        sector = {"corporate": "Corp", "municipal": "Muni", "government": "Govt"}.get(kind)
        if sector:
            body["marketSecDes"] = sector
        identifier = (
            "ID_ISIN" if re.fullmatch(r"[A-Z]{2}[A-Z0-9]{9}[0-9]", query.upper())
            else "ID_CUSIP" if re.fullmatch(r"[A-Z0-9]{9}", query.upper())
            else None
        )
        headers = {"Content-Type": "application/json"}
        if os.getenv("OPENFIGI_API_KEY"):
            headers["X-OPENFIGI-APIKEY"] = os.environ["OPENFIGI_API_KEY"]
        try:
            if identifier:
                job = {"idType": identifier, "idValue": query.upper()}
                if sector:
                    job["marketSecDes"] = sector
                response = httpx.post("https://api.openfigi.com/v3/mapping", json=[job], headers=headers, timeout=15)
                response.raise_for_status()
                payload = response.json()
                rows = payload[0].get("data", []) if payload else []
            else:
                response = httpx.post("https://api.openfigi.com/v3/search", json=body, headers=headers, timeout=15)
                response.raise_for_status()
                rows = response.json().get("data", [])
            for row in rows:
                if row.get("marketSector") not in ("Corp", "Muni", "Govt"):
                    continue
                results.append({
                    "ticker": row.get("ticker") or row["figi"],
                    "name": row.get("name") or row.get("securityDescription") or row["figi"],
                    "cik": "", "type": {"Corp": "Corporate bond", "Muni": "Municipal bond", "Govt": "Government bond"}[row["marketSector"]],
                    "id": row["figi"], "source": "OpenFIGI",
                    "source_url": "https://www.openfigi.com/",
                    "details": {k: row.get(k) for k in ("securityType", "exchCode", "compositeFIGI")},
                })
                if len(results) >= (40 if kind == "all" else 20):
                    break
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            if kind != "all":
                raise ProviderError("OpenFIGI search is unavailable or rate limited. Retry later.") from None
    return results


@router.get("/fixed-income")
def fixed_income(
    q: str = Query(min_length=2, max_length=80),
    kind: Literal["all", "treasury", "corporate", "municipal", "government"] = "all",
):
    return fixed_income_search(q.strip(), kind, int(time() // 300))


@router.get("/macro/{series}")
def macro(series: str):
    if series not in {"FEDFUNDS", "CPIAUCSL", "UNRATE", "DGS10", "T10Y2Y"}:
        raise ProviderError("Unsupported economic series.")
    if os.getenv("FRED_API_KEY"):
        return FREDProvider().observations(series)
    try:
        response = httpx.get(
            "https://alfred.stlouisfed.org/graph/alfredgraph.csv",
            params={"id": series}, timeout=30, follow_redirects=True,
        )
        response.raise_for_status()
        reader = csv.DictReader(io.StringIO(response.text.lstrip("\ufeff")))
        column = next(c for c in (reader.fieldnames or []) if c == series or c.startswith(series + "_"))
        vintage = column.removeprefix(series + "_")
        if len(vintage) == 8:
            vintage = f"{vintage[:4]}-{vintage[4:6]}-{vintage[6:]}"
        rows = []
        for row in reader:
            try:
                value = float(row[column])
                day = date.fromisoformat(row["observation_date"]).isoformat()
                if abs(value) < 1e10:
                    rows.append({"date": day, "value": value, "source": "ALFRED",
                                 "vintage": vintage, "availability": "published vintage"})
            except (ValueError, TypeError, KeyError):
                continue
        if not rows:
            raise ValueError("Empty series")
        return rows
    except (httpx.HTTPError, StopIteration, ValueError):
        raise ProviderError("Public economic data is temporarily unavailable.") from None


@router.get("/search")
def search(q: str = Query(min_length=1, max_length=80)):
    return SECProvider().search(q)


@router.get("/company/{cik}")
def company(cik: str):
    if not re.fullmatch(r"\d{1,10}", cik):
        raise ProviderError("CIK must contain 1–10 digits.")
    sec = SECProvider()
    today = date.today().isoformat()
    raw = sec.client.get(
        f"https://data.sec.gov/api/xbrl/companyfacts/CIK{int(cik):010d}.json"
    )
    return {
        "name": raw.get("entityName", cik),
        "cik": cik,
        "annual": normalize_sec(raw, today, "annual"),
        "quarterly": normalize_sec(raw, today, "quarterly"),
        "as_of": today,
        "source": "SEC EDGAR",
    }


@router.get("/prices/{symbol}")
def prices(symbol: str):
    if not re.fullmatch(r"[A-Za-z0-9.^=-]{1,16}", symbol):
        raise ProviderError("Invalid market symbol.")
    # Yahoo chart is an unofficial, unauthenticated source and may be unavailable.
    try:
        response = httpx.get(
            f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}",
            params={"range": "5y", "interval": "1d", "events": "div,splits"},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=20,
        )
        response.raise_for_status()
        result = response.json()["chart"]["result"][0]
        from datetime import UTC, datetime

        close = result["indicators"]["adjclose"][0]["adjclose"]
        return [
            {"date": datetime.fromtimestamp(t, UTC).date().isoformat(), "close": c}
            for t, c in zip(result["timestamp"], close)
            if c and c > 0
        ]
    except (httpx.HTTPError, KeyError, TypeError, IndexError, ValueError):
        raise ProviderError(
            "Market price provider unavailable. Try again or import a price CSV."
        ) from None


@router.get("/market-search")
def market_search(q: str = Query(min_length=1, max_length=80)):
    try:
        response = httpx.get(
            "https://query1.finance.yahoo.com/v1/finance/search",
            params={"q": q, "quotesCount": 20, "newsCount": 0},
            headers={"User-Agent": "Mozilla/5.0"},
            timeout=20,
        )
        response.raise_for_status()
        return [
            {
                "ticker": r["symbol"],
                "name": r.get("longname") or r.get("shortname") or r["symbol"],
                "cik": "",
                "type": r.get("quoteType", ""),
            }
            for r in response.json().get("quotes", [])
            if r.get("symbol")
        ]
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        raise ProviderError(
            "Market search is unavailable. Import a price CSV instead."
        ) from None
