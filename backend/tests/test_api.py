import hashlib
import json
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from backend.app.main import _budgets, app


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("WORKBENCH_DB", str(tmp_path / "research.db"))
    _budgets.clear()
    with TestClient(app) as c:
        yield c


def test_company_and_missing_quarters(client):
    assert client.get("/api/health").status_code == 200
    company = client.get("/api/companies/demo").json()
    assert company["source"] == "synthetic-v1" and len(company["facts"]) == 60
    assert client.get("/api/companies/demo?period=quarterly").json()["facts"] == []
    assert client.get("/api/companies/demo?as_of=2020-01-01").json()["facts"] == []
    assert client.get("/api/companies/unknown").status_code == 404
    historical = client.get("/api/companies/demo?as_of=2022-01-01").json()
    assert all(p["date"] <= "2022-01-01" for p in historical["prices"])


def test_saved_run_snapshot_report_consistency(client):
    r = client.post("/api/credit/stress", json={}).json()
    assert list(r["metrics"].values()) == pytest.approx([16000, 35000, 72000])
    snapshot = client.get(f"/api/runs/{r['id']}/snapshot").json()
    raw = json.dumps(snapshot, sort_keys=True, allow_nan=False, separators=(",", ":"))
    assert hashlib.sha256(raw.encode()).hexdigest() == r["snapshot_hash"]
    assert client.get("/api/runs").json()[0]["id"] == r["id"]
    report = client.post("/api/reports", json={"run_id": r["id"]}).json()
    pdf = client.get(report["pdf_url"])
    assert pdf.headers["content-type"] == "application/pdf"
    text = " ".join(p.extract_text() for p in PdfReader(BytesIO(pdf.content)).pages)
    assert (
        r["id"] in text and "16,000" in text and "35,000" in text and "72,000" in text
    )
    html = client.get(report["html_url"]).text
    assert r["id"] in html and r["snapshot_hash"] in html
    assert client.post("/api/reports", json={"run_id": "missing"}).status_code == 404
    second = client.post("/api/credit/stress", json={}).json()
    assert second["id"] != r["id"] and client.get(f"/api/runs/{r['id']}").json() == r


def test_forecast_and_simulation_run(client):
    r = client.post("/api/forecast/run", json={"model": "naive"}).json()
    assert r["metrics"]["mae_usd"] == r["metrics"]["baseline_mae_usd"]
    s = client.post("/api/simulation/run", json={"paths": 100, "days": 5})
    assert s.status_code == 200 and len(s.json()["bands"]) == 6
    assert (
        client.post("/api/simulation/run", json={"paths": 1000000}).status_code == 422
    )
    assert (
        client.post("/api/credit/stress", json={"scenarios": [{"pd": -1}]}).status_code
        == 422
    )
    assert (
        client.post("/api/forecast/run", json={"surprise": "ignored?"}).status_code
        == 422
    )


def test_abuse_limit(client):
    for _ in range(20):
        client.post("/api/reports", json={"run_id": "missing"})
    assert client.post("/api/reports", json={"run_id": "missing"}).status_code == 429


def test_duplicate_scenario_names_cannot_overwrite_metrics(client):
    response = client.post(
        "/api/credit/stress",
        json={"scenarios": [{"name": "Base"}, {"name": " base ", "pd": 0.12}]},
    )
    assert response.status_code == 422
    assert client.get("/api/runs").json() == []
