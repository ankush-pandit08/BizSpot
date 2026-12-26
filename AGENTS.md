# Repository Guidelines

## Project Structure

- `Doc/BizSpot_AI_Blueprint_v1.1.docx` provides the product blueprint. See `docs/PRODUCT.md` for the current public workflow and `docs/DATA_SOURCES.md` for evidence coverage.
- `.agents/skills/` contains contributor references for FastAPI, MapLibre, Playwright, and web design. `skills-lock.json` records the installed skill versions.
- The Next.js and MapLibre frontend lives in `apps/web/`. FastAPI and Alembic live in `apps/api/`. API tests are in `tests/api/`, browser tests in `apps/web/e2e/`, and product and architecture notes in `docs/`.

## Local Development

Follow `README.md` to install the API in a virtual environment and run the FastAPI and Next.js servers. From `apps/web/`, use `npm run lint`, `npm run typecheck`, and `npm run build`. From `apps/api/`, run `python -m pytest` in the virtual environment. Compose and Alembic configure optional PostgreSQL with PostGIS.

## Coding Style

For new code, use two-space indentation for TypeScript and four spaces for Python. Use PascalCase for React components and snake_case for Python modules and functions. Use ESLint and Prettier for TypeScript and Ruff for Python.

## Location Coverage

Treat all of India as the product scope, including small towns and rural areas. Accuracy is BizSpot’s main product priority. Keep coverage gaps visible and withhold scores when recent local evidence is insufficient. Use the seven-day ranking cutoff and preserve the source timestamp. Review `docs/SCORING.md` for evidence rules and field validation.

## Public Experience

- The homepage and Discover support cafés, pharmacies, and grocery stores. Keep category links, examples, and the analysis form aligned with those three choices.
- Discover starts with an India overview on the street map. Preserve the choice to search for a place, use the device location with permission, or pick a point on the map. Keep the ranked list and map markers in sync and support keyboard interaction with map controls.
- The Pune café demo preselects the catalog location and uses the regular analysis flow. On phones, bring completed results into view and keep a direct route to the selected pin.
- Business-plan suggestions are editable before analysis. Use plain language for form labels and feedback, and keep provider names out of customer-facing copy. Keep the description-sharing note available and keep any provider credentials server-side.
- Keep the public About page in sync with the proximity radius, factor weights, evidence cutoff, and scoring eligibility in `docs/SCORING.md`.

## Deployment

Use `compose.release.yaml` for the Next.js, FastAPI, and Caddy release. Follow `docs/DEPLOYMENT.md` for release settings and preflight checks. Keep runtime credentials out of the repository and submission package. Verify the homepage, Discover, and the API through the public HTTPS origin before marking a deployment complete.

## Testing and Data

Use descriptive test names that state the behavior and condition. Cover deterministic scoring, missing and stale inputs, missing local competition records, duplicate points of interest, and scoring monotonicity. With Playwright, verify map and list synchronization, responsive layouts, API error states, and visible source attribution. Include a source and date for displayed observations, and verify that the app withholds rankings when critical evidence is missing. Keep real credentials and restricted datasets out of Git.

## Commits and Pull Requests

Use short, imperative commit subjects such as `Document pilot scoring rules`. In pull requests, explain what changed and why, link the related issue when available, and report the checks you ran. Attach screenshots for visible changes and document any changes to data sources or scoring.
