# Data sources

The default mortgage portfolio and independent training cohort are generated locally with seeded pseudorandom draws. They are synthetic and do not represent actual borrowers.

The separate empirical card benchmark uses I-Cheng Yeh's [UCI Default of Credit Card Clients](https://doi.org/10.24432/C55S3H), licensed CC BY 4.0. Its next-month card default target is different from mortgage default. The extract and attribution are documented in the existing [source notes](data-sources.md).

The public context snapshot uses [BLS API v1](https://www.bls.gov/developers/home.htm) series LNS14000000 and [FHFA HPI](https://www.fhfa.gov/data/hpi/datasets) US all-transactions quarterly data. Housing is the year-over-year index change. Source URLs, periods and retrieval time are stored in the snapshot. Applying the snapshot updates two scenario inputs. Publication lags and historical revisions prevent treating this as a point-in-time backtest.

The existing macro workspace also uses public [ALFRED](https://alfred.stlouisfed.org/) snapshots. [Freddie Mac loan-level data](https://www.freddiemac.com/research/datasets/sf-loanlevel-dataset) require registration and applicable terms. The local importer accepts a user-prepared CSV. No Freddie Mac observations are bundled. Review redistribution rights before importing or sharing results.
