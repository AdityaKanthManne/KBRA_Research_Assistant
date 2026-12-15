# Data sources and licensing

Sources reviewed December 15, 2026. The repository contains no vendor market-history redistribution or restricted loan observations.

| Provider | Implemented | Provenance / limitation |
|---|---|---|
| Synthetic v1 | Three fictional companies, five annual statements, synthetic business-day prices 2021–2025, 1,800 monthly synthetic loan histories | Owned generator, fixed seeds; entirely fictional; no real issuer inference |
| SEC EDGAR | Ticker search, companyfacts, annual/quarterly duration filtering, instant facts, as-of filing selection | CIK, taxonomy, concept, unit, start/end, filing date, form, accession, source directory URL, retrieval time |
| Alpha Vantage | Unadjusted daily OHLCV adapter and API | Explicit API key; compact response; adjusted premium endpoint not implemented; not total returns |
| Local CSV | Price adapter | date/close required; adjustment metadata optional; path guards and duplicate-date validation |
| FRED | Current-vintage observations adapter and API | API key required; missing '.' observations remain null; unavailable historical publication dates; not usable for point-in-time backtests |
| Freddie Mac | Not imported | Registration/terms and reviewed field mapping required before a future importer |

## SEC normalization

Availability filtering occurs before selecting restatements. Only facts filed by the analysis date are eligible. USD facts only; annual duration 330–380 days, quarter duration 70–110 days. Instant facts use 10-K (annual) or 10-Q (quarterly). Latest eligible filing wins by metric and reporting end, with documented concept aliases and deterministic ordering. This preserves different issuer fiscal year ends and avoids combining year-to-date quarters with discrete quarters. A quarter-duration comparative fact may appear in a 10-K; it is eligible by duration. No missing field becomes zero. No fallback to synthetic data occurs inside live responses. Unsupported taxonomies, custom tags, aggregate debt reconciliation, Q4 derivation and issuer-specific restatement semantics remain limitations.

The client uses an identifying contact User-Agent, global 4 requests/second per-process ceiling, bounded retries, a timeout and a one-hour memory cache. Cached facts retain the original retrieval timestamp. The request cache is ephemeral. Live integration is opt-in and has not been credential-tested in this build.

## Official references

- [SEC APIs](https://www.sec.gov/search-filings/edgar-application-programming-interfaces)
- [SEC access guidance](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)
- [Alpha Vantage documentation](https://www.alphavantage.co/documentation/)
- [FRED API documentation](https://fred.stlouisfed.org/docs/api/fred/)
- [Freddie Mac loan-level dataset](https://www.freddiemac.com/research/datasets/sf-loanlevel-dataset)

## KBRA context and branding

The pitch links to KBRA's [overview](https://www.kbra.com/company/overview), [sustainability values](https://www.kbra.com/company/corporate-social-responsibility), [long-term rating scale](https://www.kbra.com/understanding-ratings/rating-scales/long-term-credit-rating), and the [2027 internship posting](https://job-boards.greenhouse.io/krollbondratingagency/jobs/8974231002). These were accessible on review. The mission and values are attributed summaries; the Research Design Vision is our own. Plain linked company name is used rather than redistributing a trademark logo without established usage permission. The product identity is original. No proprietary KBRA methodology is implemented.
