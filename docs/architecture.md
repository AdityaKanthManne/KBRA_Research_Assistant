# Architecture

The Next.js application exports static files for GitHub Pages. The mortgage lab shares session state across navigation modes. Model fitting, correlated simulation, monthly projections, reverse search and validation run in separate Web Workers. The browser stores experiment configurations locally and creates PDF, CSV and JSON downloads.

The mortgage calculation modules live in frontend/lib. The UI lives in frontend/components/mortgage-research-lab.tsx and mortgage-lab-views.tsx. The Python quant_engine/credit_transmission.py and browser credit-transmission.ts share deterministic financial fixtures in research/datasets. Existing FastAPI and market research tools remain available separately.

Public macro snapshots are bundled at build time. Credentials for optional server integrations stay on the server. Static hosting requires no backend for the flagship lab.
