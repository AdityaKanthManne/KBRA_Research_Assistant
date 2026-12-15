"""Live research endpoints. SEC contact identity is configured on the server."""

import re
from datetime import date

import httpx
from fastapi import APIRouter, Query

from data.adapters.providers import ProviderError, SECProvider, normalize_sec

router = APIRouter(prefix="/api/research")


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
