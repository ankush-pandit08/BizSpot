# Repository Guidelines

## Project Structure

- `Doc/BizSpot_AI_Blueprint_v1.1.docx` defines the product scope, architecture, and acceptance criteria. Location search covers India. The dashboard starts with an India overview. Presets cover cafés, pharmacies, and grocery stores, and custom profiles use validated map tags. Dated evidence is bundled for selected places across India. See `docs/DATA_SOURCES.md`.
- `.agents/skills/` contains contributor references for FastAPI, MapLibre, Playwright, and web design. `skills-lock.json` records the installed skill versions.
- The Next.js and MapLibre frontend lives in `apps/web/`. FastAPI and Alembic live in `apps/api/`. API tests are in `tests/api/`, browser tests in `apps/web/e2e/`, and product and architecture notes in `docs/`.

## Local Development

Follow `README.md` to install the API in a virtual environment and run the FastAPI and Next.js servers. From `apps/web/`, use `npm run lint`, `npm run typecheck`, and `npm run build`. From `apps/api/`, run `python -m pytest` in the virtual environment. Compose and Alembic configure optional PostgreSQL with PostGIS.

## Coding Style

For new code, use two-space indentation for TypeScript and four spaces for Python. Use PascalCase for React components and snake_case for Python modules and functions. Use ESLint and Prettier for TypeScript and Ruff for Python.

## Location Coverage

Treat all of India as the product scope, including small towns and rural areas. Accuracy is BizSpot’s main product priority. Keep coverage gaps visible and withhold scores when recent local evidence is insufficient. Use the seven-day ranking cutoff and preserve the source timestamp. Review `docs/SCORING.md` for evidence rules and field validation.

## Testing and Data

Use descriptive test names that state the behavior and condition. Cover deterministic scoring, missing and stale inputs, missing local competition records, duplicate points of interest, and scoring monotonicity. With Playwright, verify map and list synchronization, responsive layouts, API error states, and visible source attribution. Include a source and date for displayed observations, and verify that the app withholds rankings when critical evidence is missing. Keep real credentials and restricted datasets out of Git.

## Commits and Pull Requests

Use short, imperative commit subjects such as `Document pilot scoring rules`. In pull requests, explain what changed and why, link the related issue when available, and report the checks you ran. Attach screenshots for visible changes and document any changes to data sources or scoring.
