"""Refresh public GitHub Pages research snapshots. Existing data survives provider outages."""
import csv
import io
import json
import os
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "frontend/public/data"
STAMP = datetime.now(timezone.utc).isoformat()
SYMBOLS = "AAPL MSFT NVDA AMZN GOOGL TSLA META JPM BAC WMT BRK-B JNJ XOM V MA SPY QQQ VTI IWM DIA AGG BND TLT LQD HYG GLD".split()
CIKS = {"AAPL": "320193", "MSFT": "789019", "NVDA": "1045810", "AMZN": "1018724",
        "GOOGL": "1652044", "TSLA": "1318605", "META": "1326801", "JPM": "19617",
        "BAC": "70858", "WMT": "104169", "JNJ": "200406", "XOM": "34088"}
FIGI_QUERIES = [("Apple", "Corp"), ("Microsoft", "Corp"), ("Treasury", "Govt"), ("California", "Muni")]


def request(url, payload=None, agent="CreditResearchWorkbench/1.0"):
    headers = {"User-Agent": agent, "Accept": "application/json" if payload else "*/*"}
    if payload is not None:
        headers["Content-Type"] = "application/json"
        if os.environ.get("OPENFIGI_API_KEY"):
            headers["X-OPENFIGI-APIKEY"] = os.environ["OPENFIGI_API_KEY"]
    req = urllib.request.Request(url, data=json.dumps(payload).encode() if payload is not None else None, headers=headers)
    with urllib.request.urlopen(req, timeout=25) as response:
        return response.read().decode("utf-8-sig")


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, separators=(",", ":")))


def listings():
    rows = {}
    for filename in ("nasdaqlisted.txt", "otherlisted.txt"):
        data = request("https://www.nasdaqtrader.com/dynamic/SymDir/" + filename)
        for r in csv.DictReader(io.StringIO(data), delimiter="|"):
            symbol = r.get("Symbol") or r.get("ACT Symbol")
            if not symbol or symbol.startswith("File Creation") or r.get("Test Issue") == "Y":
                continue
            name = r.get("Security Name", "")
            if not name:
                continue
            rows[symbol] = {"ticker": symbol, "name": name, "cik": CIKS.get(symbol, ""),
                            "type": "ETF" if r.get("ETF") == "Y" else "EQUITY"}
    return list(rows.values())


def main():
    catalog_path = ROOT / "catalog.json"
    previous = json.loads(catalog_path.read_text()) if catalog_path.exists() else {}
    try:
        securities = listings()
        if len(securities) < 1000:
            raise ValueError("Incomplete exchange directory")
        previous.update({"securities": securities, "listings_as_of": STAMP,
                         "listing_source": "Nasdaq Trader symbol directory"})
    except Exception as e:
        print("Listing refresh skipped:", type(e).__name__)
    bonds = []
    for i, (query, sector) in enumerate(FIGI_QUERIES):
        try:
            data = json.loads(request("https://api.openfigi.com/v3/search",
                                      {"query": query, "marketSecDes": sector}))
            for r in data.get("data", [])[:50]:
                if not r.get("figi") or r.get("marketSector") not in ("Corp", "Muni", "Govt"):
                    continue
                bonds.append({"ticker": r.get("ticker") or r["figi"], "name": r.get("name") or r["figi"],
                              "cik": "", "id": r["figi"], "source": "OpenFIGI snapshot",
                              "source_url": "https://www.openfigi.com/",
                              "type": {"Corp": "Corporate bond", "Muni": "Municipal bond", "Govt": "Government bond"}[r["marketSector"]],
                              "details": {"securityType": r.get("securityType"), "exchCode": r.get("exchCode")}})
        except Exception as e:
            print("Bond refresh skipped:", type(e).__name__)
        if i < len(FIGI_QUERIES) - 1:
            time.sleep(13)
    if bonds:
        previous.update({"bonds": list({r["id"]: r for r in bonds}.values()), "bonds_as_of": STAMP})
    if previous:
        save(catalog_path, previous)
    for symbol in SYMBOLS:
        try:
            url = "https://query1.finance.yahoo.com/v8/finance/chart/" + urllib.parse.quote(symbol) + "?range=5y&interval=1d"
            result = json.loads(request(url, agent="Mozilla/5.0"))["chart"]["result"][0]
            closes = result["indicators"]["adjclose"][0]["adjclose"]
            prices = [{"date": datetime.fromtimestamp(t, timezone.utc).date().isoformat(), "close": round(c, 5)}
                      for t, c in zip(result["timestamp"], closes) if c and c > 0]
            if len(prices) < 60:
                raise ValueError("Incomplete history")
            save(ROOT / "prices" / (symbol + ".json"), {"as_of": STAMP, "source": "Yahoo Finance adjusted closes", "prices": prices})
        except Exception as e:
            print("Price refresh skipped", symbol, type(e).__name__)
    agent = os.environ.get("SEC_USER_AGENT", "")
    if "@" in agent and "example.com" not in agent:
        # Uses the same normalization as the hosted API. Install httpx to run this optional step.
        import sys
        sys.path.insert(0, str(ROOT.parents[2]))
        from data.adapters.providers import normalize_sec
        for symbol, cik in CIKS.items():
            try:
                raw = json.loads(request(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{int(cik):010d}.json", agent=agent))
                today = datetime.now(timezone.utc).date().isoformat()
                save(ROOT / "filings" / (cik + ".json"), {"name": raw.get("entityName", symbol), "cik": cik,
                     "annual": normalize_sec(raw, today, "annual"), "quarterly": normalize_sec(raw, today, "quarterly"),
                     "as_of": today, "source": "SEC EDGAR snapshot"})
            except Exception as e:
                print("Filing refresh skipped", symbol, type(e).__name__)
            time.sleep(0.3)
    print("Public catalog refresh finished")


if __name__ == "__main__":
    main()
