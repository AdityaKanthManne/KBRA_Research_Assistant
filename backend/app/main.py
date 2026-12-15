import json
import logging
import os
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime
from functools import lru_cache
from typing import Literal

from fastapi import FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.app import store
from data.adapters.providers import (
    AlphaVantageProvider,
    FREDProvider,
    ProviderError,
    SECProvider,
)
from data.demo.generate import COMPANIES, facts, loans, prices
from quant_engine.models import credit_train, expected_loss, forecast, simulate
from reports.renderers.report import html_report, pdf_report

log = logging.getLogger("workbench")


@asynccontextmanager
async def lifespan(app):
    store.migrate()
    yield


from backend.app.research import router as research_router

app = FastAPI(title="Credit Research Workbench", version="0.1.0", lifespan=lifespan)
app.include_router(research_router)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

# Local-first budget: synchronous runs are bounded and limited per client.
_budgets = {}
_lock = threading.Lock()


@app.middleware("http")
async def limits(request: Request, call_next):
    if request.method == "POST":
        if int(request.headers.get("content-length", "0")) > 32768:
            return Response("Request too large", status_code=413)
        host = request.client.host if request.client else "local"
        now = time.monotonic()
        with _lock:
            recent = [t for t in _budgets.get(host, []) if now - t < 60]
            if len(recent) >= 20:
                return Response(
                    "Too many research requests; retry in one minute.", status_code=429
                )
            _budgets[host] = recent + [now]
    started = time.monotonic()
    response = await call_next(request)
    log.info(
        json.dumps(
            {
                "method": request.method,
                "status": response.status_code,
                "duration_ms": round((time.monotonic() - started) * 1000),
            }
        )
    )
    return response


@app.exception_handler(ProviderError)
async def provider_error(request, exc):
    return Response(
        json.dumps({"detail": str(exc)}), status_code=502, media_type="application/json"
    )


@app.exception_handler(KeyError)
async def missing(request, exc):
    return Response(
        json.dumps({"detail": str(exc)}), status_code=404, media_type="application/json"
    )


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return Response(
        json.dumps({"detail": str(exc)}), status_code=422, media_type="application/json"
    )


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class ForecastRequest(Strict):
    symbol: Literal["DEMO", "HARB", "CEDR"] = "DEMO"
    horizon: int = Field(5, ge=1, le=60)
    lookback: int = Field(20, ge=5, le=120)
    alpha: float = Field(1, ge=0, le=100)
    model: Literal["ridge", "naive"] = "ridge"


class SimulationRequest(Strict):
    initial: float = Field(100, gt=0, le=1e7)
    drift: float = Field(0.06, ge=-1, le=1)
    volatility: float = Field(0.22, ge=0, le=2)
    days: int = Field(90, ge=1, le=252)
    paths: int = Field(10000, ge=100, le=10000)
    seed: int = Field(42, ge=0, le=2**32 - 1)


class CreditRequest(Strict):
    regularization: float = Field(1, ge=0.01, le=100)
    seed: int = Field(42, ge=0, le=2**32 - 1)


class Scenario(Strict):
    name: str = Field("Custom", min_length=1, max_length=60)
    pd: float = Field(0.04, ge=0, le=1)
    lgd: float = Field(0.4, ge=0, le=1)
    ead: float = Field(1e6, ge=0, le=1e12)


class StressRequest(Strict):
    scenarios: list[Scenario] = Field(
        default_factory=lambda: [
            Scenario(name="Base"),
            Scenario(name="Adverse", pd=0.07, lgd=0.5),
            Scenario(name="Severe", pd=0.12, lgd=0.6),
        ],
        min_length=1,
        max_length=10,
    )

    @model_validator(mode="after")
    def unique_names(self):
        names = [s.name.casefold() for s in self.scenarios]
        if len(set(names)) != len(names):
            raise ValueError("Scenario names must be unique to preserve all metrics.")
        return self


class ReportRequest(Strict):
    run_id: str = Field(min_length=1, max_length=40)


@lru_cache(maxsize=1)
def sec():
    return SECProvider()


@lru_cache(maxsize=1)
def market():
    return AlphaVantageProvider()


def execute(model, config, dataset, fn):
    started = time.monotonic()
    result = fn()
    return store.save_run(model, config, dataset, result, time.monotonic() - started)


@app.get("/api/health")
def health():
    return {"status": "ok", "mode": "demo", "as_of": "2025-12-31", "version": "0.1.0"}


@app.get("/api/companies/search")
def search(q: str = Query("", max_length=100), mode: Literal["demo", "live"] = "demo"):
    return (
        COMPANIES
        if mode == "demo" and not q
        else [r for r in COMPANIES if q.lower() in (r["name"] + r["ticker"]).lower()]
        if mode == "demo"
        else sec().search(q)
    )


@app.get("/api/companies/{cik}")
def company(
    cik: str,
    mode: Literal["demo", "live"] = "demo",
    as_of: date = date(2025, 12, 31),
    period: Literal["annual", "quarterly"] = "annual",
):
    if mode == "live":
        return {
            **sec().facts(cik, as_of.isoformat(), period),
            "source": "SEC EDGAR",
            "as_of": str(as_of),
            "period": period,
        }
    found = next(
        (c for c in COMPANIES if c["cik"] == cik or c["ticker"] == cik.upper()), None
    )
    if not found:
        raise KeyError("Company not found")
    return {
        **found,
        "facts": [r for r in facts(found["ticker"]) if r["filed"] <= str(as_of)]
        if period == "annual"
        else [],
        "prices": [r for r in prices(found["ticker"]) if r["date"] <= str(as_of)],
        "source": "synthetic-v1",
        "as_of": str(as_of),
        "period": period,
    }


@app.get("/api/companies/{cik}/facts")
def financials(
    cik: str,
    as_of: date = date(2025, 12, 31),
    period: Literal["annual", "quarterly"] = "annual",
    mode: Literal["demo", "live"] = "demo",
):
    return company(cik, mode, as_of, period)["facts"]


@app.get("/api/markets/{symbol}/prices")
def price_history(
    symbol: str,
    mode: Literal["demo", "live"] = "demo",
    start: date = date(2021, 1, 1),
    end: date = date(2025, 12, 31),
):
    if start > end:
        raise ValueError("Start must precede end")
    return (
        [r for r in prices(symbol) if str(start) <= r["date"] <= str(end)]
        if mode == "demo"
        else market().get_daily_prices(symbol, str(start), str(end))
    )


@app.get("/api/economics/{series_id}")
def economics(series_id: str):
    return FREDProvider().observations(series_id)


@app.post("/api/forecast/run")
def run_forecast(body: ForecastRequest):
    config = body.model_dump()
    data = prices(body.symbol)
    return execute(
        body.model,
        config,
        data,
        lambda: forecast(data, **{k: v for k, v in config.items() if k != "symbol"}),
    )


@app.post("/api/simulation/run")
def run_simulation(body: SimulationRequest):
    config = body.model_dump()
    return execute("gbm", config, {"assumptions": config}, lambda: simulate(**config))


@app.post("/api/credit/train")
def run_credit(body: CreditRequest):
    data = loans(body.seed)
    return execute(
        "logistic_regression",
        body.model_dump(),
        data.to_dict(orient="records"),
        lambda: credit_train(data, body.regularization),
    )


@app.post("/api/credit/stress")
def stress(body: StressRequest):
    config = body.model_dump()
    rows = [
        {**s.model_dump(), "expected_loss": expected_loss(s.pd, s.lgd, s.ead)}
        for s in body.scenarios
    ]
    return execute(
        "expected_loss",
        config,
        config,
        lambda: {
            "scenarios": rows,
            "metrics": {
                r["name"] + " expected loss USD": r["expected_loss"] for r in rows
            },
            "target": "12-month expected loss under assumed PD, LGD and EAD",
            "limitations": [
                "Illustrative, user-assumed default probabilities; separate from modeled delinquency.",
                "Constant exposure and severity; no discounting, correlation or recovery timing.",
            ],
        },
    )


@app.get("/api/runs")
def runs():
    return store.list_runs()


@app.get("/api/runs/{id}")
def run(id: str):
    return store.get_run(id)


@app.get("/api/runs/{id}/snapshot")
def snapshot(id: str):
    return store.get_snapshot(store.get_run(id)["snapshot_hash"])


@app.get("/api/reports")
def reports():
    with store.connect() as c:
        return [
            dict(r) for r in c.execute("SELECT * FROM reports ORDER BY created_at DESC")
        ]


@app.post("/api/reports")
def create_report(body: ReportRequest):
    store.get_run(body.run_id)
    id = "RPT-" + uuid.uuid4().hex[:12]
    with store.connect() as c:
        c.execute(
            "INSERT INTO reports VALUES(?,?,?)",
            (id, body.run_id, datetime.now(UTC).isoformat()),
        )
    return {
        "id": id,
        "run_id": body.run_id,
        "pdf_url": f"/api/reports/{id}/pdf",
        "html_url": f"/api/reports/{id}/html",
    }


@app.get("/api/reports/{id}/{format}")
def report_download(id: str, format: Literal["pdf", "html"]):
    with store.connect() as c:
        row = c.execute("SELECT run_id FROM reports WHERE id=?", (id,)).fetchone()
    if not row:
        raise KeyError("Report not found")
    run = store.get_run(row[0])
    payload = pdf_report(run) if format == "pdf" else html_report(run)
    return Response(
        payload,
        media_type="application/pdf" if format == "pdf" else "text/html",
        headers={"Content-Disposition": f'inline; filename="{id}.{format}"'},
    )
