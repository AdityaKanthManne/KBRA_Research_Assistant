# Architecture

```mermaid
flowchart LR
  Browser[Next.js / React / Recharts] -->|same-origin /api proxy| API[FastAPI / Pydantic]
  API --> Engine[Framework-independent Python engine]
  API --> Providers[Synthetic / SEC / Alpha Vantage / FRED / CSV]
  Engine --> Registry[SQLite: immutable runs + exact snapshots]
  Registry --> Reports[ReportLab PDF + HTML exports]
  CLI[python -m quant_engine] --> Engine
```

The first release is a local-first, single-user application. Seven screens share persistent client state in the root layout. API requests use the Next.js server proxy; credentials never reach browser bundles. SQLite migrations initialize on FastAPI startup. Snapshot SHA-256 hashes use canonical JSON with sorted keys; runs store code HEAD, dirty status, a source-tree fingerprint, timing, feature definitions, configuration and metrics. A duplicate configuration creates a new run when executed. Report records point to immutable runs and are rendered on request.

Run endpoints are synchronous and bounded: at most 10,000 × 252 simulation steps, 1,800 credit loans, and 20 POSTs/client/minute per process. The UI shows processing state and changed-configuration warnings. No background queue or progress streaming is implemented. Cache is in-memory with a one-hour TTL. This process-local design is appropriate for a local demo, not multi-tenant deployment.

## Database and scope

Version 1 contains schema_migrations, snapshots, runs, and reports. Raw inputs live in exact snapshots rather than duplicated tables. Company, financial-fact, market, and macro data are currently provider responses with an in-memory cache; a normalized persistent observation warehouse and separate metrics/scenario tables remain future work. No historical run is updated through the API. Reports are reproducible from stored results; source fingerprints identify uncommitted source code but do not archive the source tree. Keep the matching Git revision for replay.

## Deployment

Docker Compose binds both ports only to localhost and persists SQLite in a named volume. No service was deployed. Frontend and backend containers run as non-root users. Before public hosting, add authentication, shared request/job budgets, a bounded worker queue, durable provider caches, TLS, backups, access controls, and operational observability. Do not expose the local demo directly to the internet.

## GitHub Pages edition

`npm run build:pages` builds a separate static export with explicit route HTML and a repository base path. The API transport switches at compile time to `browser-api.ts`: immutable runs/snapshots/reports are stored in IndexedDB, while `model-worker.ts` executes browser-native ridge, logistic Newton fitting, GBM and expected-loss calculations off the UI thread. jsPDF creates portable reports on the visitor's device. No live server, service worker, CDN runtime or secret is required. Browser model results are checked against independent Python reference metrics bundled with the synthetic fixture; the reference outputs are not used by the model implementation. See github-pages.md for publication and storage semantics.
