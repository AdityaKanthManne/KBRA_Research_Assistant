# Reproducibility

Install Node 20.9+ and Python 3.11+. From the repository root

```bash
npm ci --prefix frontend
npm --prefix frontend run typecheck
npm --prefix frontend run build:pages
npm --prefix frontend run preview:pages
```

Open http://127.0.0.1:4173/KBRA_Research_Assistant/ and launch the mortgage case. Save an experiment in Experiments and export its JSON. Reproduce restores model, scenario, simulation and deal settings. Imported records remain local to the session and must be reimported with the matching SHA-256 before replay. The JSON excludes raw loan data.

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -e '.[test]'
pytest -q
npx --prefix frontend playwright install chromium
npm --prefix frontend run test:pages
```

For screenshots and timing, build the static export and run `node frontend/scripts/benchmark-mortgage.mjs` with Playwright Chromium installed. The script starts the preview on port 4173. Seeds reproduce deterministic calculations for the same implementation and inputs. Runtime and browser memory vary by machine.

For a fresh public macro snapshot run `python3 scripts/refresh_public_macro_context.py`. Network access is required for refresh only. Review changed observation periods before publishing.
