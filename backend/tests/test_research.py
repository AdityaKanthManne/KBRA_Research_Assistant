from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.research import fixed_income_search


def test_macro_public_fallback(monkeypatch):
    monkeypatch.delenv("FRED_API_KEY", raising=False)
    with patch("backend.app.research.httpx.get") as get:
        get.return_value.text = "observation_date,UNRATE_20261205\n2026-11-01,4.2\n"
        with TestClient(app) as client:
            response = client.get("/api/research/macro/UNRATE")
        assert response.status_code == 200
        assert response.json()[0]["value"] == 4.2
        assert response.json()[0]["vintage"] == "2026-12-05"


def test_company_rejects_invalid_cik():
    with TestClient(app) as client:
        assert client.get('/api/research/company/invalid').status_code == 502


def test_company_normalizes_both_periods():
    raw = {'cik': 123, 'entityName': 'Test issuer', 'facts': {'us-gaap': {}}}
    with patch('backend.app.research.SECProvider') as provider:
        provider.return_value.client.get.return_value = raw
        with TestClient(app) as client:
            response = client.get('/api/research/company/123')
        assert response.status_code == 200
        assert response.json()['annual'] == []
        assert response.json()['quarterly'] == []
        provider.return_value.client.get.assert_called_once()


def test_adjusted_market_prices():
    with patch('backend.app.research.httpx.get') as get:
        get.return_value.json.return_value = {
            'chart': {'result': [{'timestamp': [1704067200],
                                  'indicators': {'adjclose': [{'adjclose': [42.5]}]}}]}
        }
        with TestClient(app) as client:
            response = client.get('/api/research/prices/TEST')
        assert response.json() == [{'date': '2024-01-01', 'close': 42.5}]


def test_treasury_cusip_search():
    fixed_income_search.cache_clear()
    with patch("backend.app.research.httpx.get") as get:
        get.return_value.json.return_value = {"data": [{
            "cusip": "912797VA2", "security_type": "Bill",
            "security_term": "13-Week", "maturity_date": "2027-01-01",
        }]}
        rows = fixed_income_search("912797VA2", "treasury", 0)
        assert rows[0]["type"] == "Treasury"
        assert rows[0]["details"]["maturity_date"] == "2027-01-01"
        assert "cusip:eq:912797VA2" in get.call_args.kwargs["params"]["filter"]


def test_corporate_bond_search():
    fixed_income_search.cache_clear()
    with patch("backend.app.research.httpx.post") as post:
        post.return_value.json.return_value = {"data": [{
            "figi": "BBGTEST", "ticker": "IBM", "name": "IBM Bond", "marketSector": "Corp"
        }]}
        rows = fixed_income_search("IBM", "corporate", 0)
        assert rows[0]["type"] == "Corporate bond"
        assert post.call_args.kwargs["json"]["marketSecDes"] == "Corp"
