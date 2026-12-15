from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.main import app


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
