# Live research workspace

## GitHub Pages fallback

Economic charts use published ALFRED vintage snapshots for FEDFUNDS, CPIAUCSL, UNRATE, DGS10 and T10Y2Y. The Pages workflow refreshes them using public CSV downloads without a FRED API key. Observation dates and vintage dates are displayed separately. The hosted API also falls back to public ALFRED downloads when `FRED_API_KEY` is unset.

When `RESEARCH_API_URL` is unset, the published site searches a snapshot of US exchange listings and selected OpenFIGI bond identifiers. US Treasury search calls the public Treasury API directly from the browser. Selected stocks and ETFs have dated Yahoo Finance price snapshots. Other price histories can be imported as CSV.

The Pages workflow refreshes public snapshots on weekday evenings and on deployment. Optional GitHub Actions secrets `SEC_USER_AGENT` and `OPENFIGI_API_KEY` enable SEC filing snapshot refreshes and higher OpenFIGI limits. Use an identifying name and real contact email for SEC access. SEC snapshots cover the issuers listed in `scripts/refresh_public_catalog.py`. Without a hosted API, arbitrary live quotes and full issuer financials are unavailable.

For full live search and financial data, configure `RESEARCH_API_URL` as described below.

## Multi-asset search

Select All assets, Stocks, ETFs, Corporate bonds, Municipal bonds, Government bonds or US Treasuries on the dashboard. Search by name, ticker or CUSIP where supported.

- SEC EDGAR supplies US reporting issuer financial statements. Set `SEC_USER_AGENT` to an identifying name and contact email.
- Yahoo Finance supplies unofficial market search and adjusted price history for supported symbols. Availability and terms vary.
- US Treasury Fiscal Data supplies auction reference records for bills, notes and bonds. Broad searches cover the latest 500 auction records. Exact nine-character CUSIPs are queried directly.
- OpenFIGI supplies corporate, municipal and government bond identifiers. An optional `OPENFIGI_API_KEY` on the server increases search limits. Anonymous search is limited to five requests per minute per IP. Results are cached for up to five minutes per process.

Bond results provide reference information. Auction yields are not secondary-market quotes. Corporate and municipal trade pricing requires a separately entitled data provider such as FINRA TRACE. Search coverage varies by source.

Source documentation: [Treasury auctions](https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/treasury-securities-auctions-data-updated), [OpenFIGI API](https://www.openfigi.com/api/documentation), [FINRA data](https://developer.finra.org/docs).

The dashboard searches SEC reporting issuers and market securities by name or ticker. SEC filings provide annual and quarterly facts with filing dates and links. Market prices use Yahoo Finance's unofficial chart endpoint and adjusted closes when available. Market search and prices depend on that service's availability and terms. ETFs generally do not have corporate SEC financial statements.

## Run locally

Start the FastAPI server with a real SEC contact identity.

```bash
export SEC_USER_AGENT="YourName your-real-email@your-domain.com"
export FRONTEND_ORIGIN="http://localhost:3000,http://127.0.0.1:3000"
.venv/bin/uvicorn backend.app.main:app --port 8000
```

In another terminal run `npm --prefix frontend run dev` and open http://localhost:3000.

## GitHub Pages

GitHub Pages hosts static files. Live searches and prices require the FastAPI service to be hosted separately over HTTPS. Deploy the repository using a Python service or the provided backend Dockerfile. Set SEC_USER_AGENT to an identifying name and real contact email on that service. Set FRONTEND_ORIGIN to your GitHub Pages origin, such as https://adityakanthmanne.github.io. The service must expose /api/research/search, /market-search, /company/{cik} and /prices/{symbol}.

In the GitHub repository open Settings → Secrets and variables → Actions → Variables. Set RESEARCH_API_URL to the HTTPS service URL including /api/research. Run the Pages workflow again. No API credentials belong in the frontend. Until a backend is configured, the static site can import financial JSON and price CSV and run the model lab and report builder locally.

## Model interpretation

The model lab aligns the asset and benchmark on matching dates. Buy and hold, prior-session momentum and a trailing moving-average strategy use the same evaluation window. Sliders change the evaluation window and risk penalty. Alpha is annualized mean strategy return minus beta times mean benchmark return, with a zero risk-free rate. Beta is covariance divided by benchmark variance. The risk score is annualized compounded return minus the selected penalty times annualized volatility. Results are exploratory, gross of trading costs, and use the same period for evaluation. No future data is used for signals.

The report builder supports drag-and-drop ordering, keyboard move controls, editable notes, sourced financial facts, model notes, Markdown export and print-to-PDF. Browser storage retains the current workspace on the device.

## Imports

Price CSV requires date and adjusted_close (or close), with at least 60 unique ISO dates. Supply a matching benchmark CSV. Unadjusted closes exclude dividends and may distort returns around splits.

Financial JSON requires name, cik, annual and quarterly arrays. Each fact includes metric, value, unit, end and filed. Include source_url, concept, form and accession where available. Supported metrics include revenue, operating_income, net_income, assets, liabilities, cash, operating_cash_flow, capex, interest_expense, current_assets and current_liabilities.

A Render Blueprint is included in `render.yaml`. Create a web service from the repository, set the two environment variables above, and use its HTTPS URL with `/api/research` appended as the GitHub Actions variable. Hosting availability and pricing depend on the provider. The API is public and intended for read-only research. Add rate limiting at the hosting edge before broad public use. No hosted service has been provisioned by this change.
