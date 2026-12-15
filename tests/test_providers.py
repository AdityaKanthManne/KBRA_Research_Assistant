import httpx
import pytest

from data.adapters.providers import (
    AlphaVantageProvider,
    JSONClient,
    LocalCSVProvider,
    ProviderError,
    normalize_sec,
)


def payload():
    return {
        "cik": 123,
        "facts": {
            "us-gaap": {
                "Revenues": {
                    "units": {
                        "USD": [
                            {
                                "val": 100,
                                "start": "2020-01-01",
                                "end": "2020-12-31",
                                "filed": "2021-02-01",
                                "form": "10-K",
                                "accn": "1-2",
                            },
                            {
                                "val": 120,
                                "start": "2020-01-01",
                                "end": "2020-12-31",
                                "filed": "2022-02-01",
                                "form": "10-K/A",
                                "accn": "1-3",
                            },
                            {
                                "val": 30,
                                "start": "2020-10-01",
                                "end": "2020-12-31",
                                "filed": "2021-02-01",
                                "form": "10-K",
                                "accn": "1-2",
                            },
                        ],
                        "shares": [
                            {
                                "val": 999,
                                "end": "2020-12-31",
                                "filed": "2021-01-01",
                                "form": "10-K",
                            }
                        ],
                    }
                }
            }
        },
    }


def test_sec_point_in_time_restatement_unit_and_duration():
    early = normalize_sec(payload(), "2021-12-31")
    late = normalize_sec(payload(), "2022-12-31")
    assert len(early) == 1 and early[0]["value"] == 100
    assert len(late) == 1 and late[0]["value"] == 120
    assert early[0]["unit"] == "USD" and early[0]["source_url"].startswith(
        "https://www.sec.gov/"
    )
    assert normalize_sec(payload(), "2020-01-01") == []
    assert normalize_sec(payload(), "2021-12-31", "quarterly")[0]["value"] == 30
    assert all(r["metric"] != "debt" for r in early)


def test_csv_duplicate_and_path_guard(tmp_path):
    (tmp_path / "X.csv").write_text("date,close\n2020-01-01,100\n2020-01-01,101\n")
    provider = LocalCSVProvider(tmp_path)
    with pytest.raises(ProviderError):
        provider.get_daily_prices("X", "2020", "2021")
    with pytest.raises(ProviderError):
        provider.get_daily_prices("../X", "2020", "2021")


def test_provider_error_does_not_expose_key(monkeypatch):
    monkeypatch.setenv("ALPHA_VANTAGE_API_KEY", "secret-for-test")

    def fail(*args, **kwargs):
        raise httpx.ConnectError("url?apikey=secret-for-test")

    monkeypatch.setattr(httpx, "get", fail)
    monkeypatch.setattr("data.adapters.providers.time.sleep", lambda _: None)
    with pytest.raises(ProviderError) as err:
        AlphaVantageProvider().get_daily_prices("X", "2020", "2021")
    assert "secret-for-test" not in str(err.value)


def test_json_cache(monkeypatch):
    calls = []

    def get(url, **kwargs):
        calls.append(url)
        return httpx.Response(200, json={"ok": True}, request=httpx.Request("GET", url))

    monkeypatch.setattr(httpx, "get", get)
    monkeypatch.setattr("data.adapters.providers.time.sleep", lambda _: None)
    client = JSONClient()
    assert client.get("https://example.test") == client.get("https://example.test")
    assert len(calls) == 1
