# BizSpot AI

BizSpot AI helps entrepreneurs explore potential business locations across India. Describe the business you want to open and choose a city, town or village, or search near your device location. Run an analysis to see a shortlist where the map provides enough evidence. Each score shows nearby places and what information is missing.

## Try the live demo

Open the [Pune café demo](https://172.104.207.238/discover?demo=pune-cafe#search-setup) and choose **Run analysis**. Open the first shortlist entry to see its map pin, nearby customer places and similar businesses. Open **On-Site Check** to see what you can verify during a visit. The source date appears with the results, and map scores exclude rent.

## Run locally

Requires Node.js 24 LTS, npm, and Python 3.12 or newer. A database is optional for the current analysis workflow. Run these commands from the repository root in PowerShell.

```powershell
python -m venv .venv
& ./.venv/Scripts/python.exe -m pip install -e './apps/api[dev]'
$env:BIZSPOT_OVERPASS_FALLBACK_URL = 'https://ovp.dresel.systems/api-as/interpreter'
& ./.venv/Scripts/python.exe -m uvicorn bizspot.main:app --host 127.0.0.1 --port 8000
```

Start the web app in a second terminal.

```powershell
cd apps/web
npm ci
npm run dev
```

Open [BizSpot AI](http://localhost:3000) and [API docs](http://127.0.0.1:8000/docs). Set `$env:BIZSPOT_DATA_MODE = "snapshot"` before starting the API to test with bundled city snapshots. In the default mode the API tries live evidence, then a dated snapshot. The example enables Dresel Asia as a free, low-volume backup after a primary failure. Review its fair-use and privacy terms before using the same setting on another deployment. [Map providers](docs/DATA_SOURCES.md) Next.js forwards the seven public BizSpot API routes to the local server.

The optional environment variables are listed in [.env.example](.env.example). Set API variables in the API terminal and web variables in the web terminal or `apps/web/.env.local`. For PostGIS, set a local `POSTGRES_PASSWORD` and a matching `DATABASE_URL` in the terminal, then run `docker compose up -d postgres`. Use `postgresql+psycopg://bizspot:<url-encoded-password>@127.0.0.1:5432/bizspot` as the URL and apply the migration from `apps/api` with `python -m alembic upgrade head` in the virtual environment.

## Fill filters from a business plan

The dashboard supports cafés, pharmacies, and grocery stores. Choose a category on the home page or in the dashboard. For one of those businesses, you can also enter a plan and choose **Suggest search details**. With OpenRouter connected, BizSpot extracts the category, location, investment, monthly rent, customers, property size, parking and accessibility. Review the editable fields before choosing **Run analysis**. Unresolved or shared place names can be selected in the location search.

Expose `OPENROUTER_API_KEY` to the API process from your secret store. If you are entering the key locally instead, run this masked PowerShell prompt before starting Uvicorn in the same terminal.

```powershell
$env:OPENROUTER_API_KEY = [Net.NetworkCredential]::new("", (Read-Host "OpenRouter API key" -AsSecureString)).Password
```

OpenRouter receives the plan when autofill is requested. Keep the key in the API environment. The default model is `openai/gpt-oss-20b` on OpenRouter. An optional `OPENROUTER_MODEL` override must support strict structured outputs. The form uses local extraction when the key is unset or OpenRouter is unavailable. Common business ideas can still be matched from their names. [OpenRouter setup](https://openrouter.ai/docs/quickstart) · [Structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs)

## Explore the map

Switch **Map view** between Overview, Ranked areas, Competitors, Customer places, and Public transit. The street map shows the India overview and any analysis grid while tiles load. Drag the handle below the map to change its height, or focus the handle and use the up and down arrow keys. Competitor, customer-place, and transit views keep a lighter grid so you can still select an area. Custom businesses use bounded OpenStreetMap evidence for the selected criteria. Live map evidence has dated custom snapshots as a fallback in supported places. Rank appears only where recent mapped competitors and potential customer locations support it.

Turn on **3D view** to tilt and rotate the map. In Overview and Ranked areas, taller blocks represent higher suitability scores.

Progress and retry messages appear next to the action you used. After analysis, press Tab from **Run analysis** to **Go to area results**. Enter moves focus to **Areas to check**, and the next Tab reaches the first available area. If mapped places are available but the evidence is too sparse to score, select an unranked area to see what is missing.

The results open on the full search area with the highest-ranked area highlighted when a ranking is available. Use **Show search area** to restore the overview after zooming or panning. On phones, map controls sit below the map. The map remains keyboard-accessible and shows a focus outline.

### Street photos

Choose **Nearby photos** for an area or **View nearby photos** from a map marker. To choose a spot yourself, select **Pick a photo spot**. Click or tap the map, or pan with the arrow keys and press Enter to use the crosshair. **Use map center** also opens the spot under the crosshair. Escape cancels picking or closes the viewer and returns focus to its opener.

Where KartaView has public imagery, browse photos and zoom in. Focus a zoomed photo to pan with the arrow keys, or drag it with the mouse. Capture dates and distance from the selected spot appear when available. **Open Google Street View** opens a 360° viewer in Google Maps if the spot is covered. The street map and photo features need no API key.

## Choose an Indian location

The dashboard starts with a map of India. Start typing a city, town or village and choose a suggestion by district and state. Use the arrow keys and Enter to choose a place, or select **Use my location**. Add a district to narrow a common name, such as `Rampur, Shimla`. The offline GeoNames index includes 549,061 populated places across all 36 states and union territories. Places with the same name and district also show coordinates. Analysis uses a local window around the selected place. Place search, public OpenStreetMap queries, and local snapshot import use no paid API key.

## Find areas near you

When your plan leaves the place blank, **Fill filters from plan** asks for browser location permission and selects **My location**. You can also choose **Use my location** directly. Select a business category and choose **Find areas near me** to run the search. A place chosen in the search box stays selected when the plan leaves it blank. Browser location works on HTTPS and localhost. The search uses a 3 km straight-line radius by default, adjustable from 1 to 5 km. When saved map data covers only part of the radius, the dashboard labels partial coverage and leaves unsupported areas unranked. Choosing a city, town or village runs the named-place analysis.

The blue marker shows your device reading and the dashed outer circle shows the search radius. Analysis uses the position shown on the map until you refresh or change it. If the device reading is off, unavailable, or has estimated accuracy worse than 1 km, search for a place or use **Choose a point** on the map. Click or tap a point, or pan to it and select **Search from map center**. Results show approximate distance and rank areas only when recent local evidence supports a score. Unclear place names from the plan need confirmation before an automatic nearby search.

## Submit and review a commercial property

Use the [property listings API](docs/API.md) to submit a unit with its exact address and PIN code, coordinates, asking rent, size, availability, and a public HTTPS evidence link. A deposit, photo link and business contact are optional. Share a contact only with permission. Pending submissions stay private while an operator checks the source.

Run the operator commands from the same directory used to launch the API. The default SQLite file is `.bizspot/properties.sqlite3`. Set `BIZSPOT_PROPERTY_DB` to an absolute path if the API and operator use different working directories.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.property_listings queue
$submissionId = 'paste-the-submission-id'
& ./.venv/Scripts/python.exe -m bizspot.property_listings show $submissionId
& ./.venv/Scripts/python.exe -m bizspot.property_listings verify $submissionId --note "Confirmed the unit, vacancy, asking rent, and sharing permission"
```

Use `reject` on insufficient evidence and `withdraw` when a previously reviewed listing is no longer eligible. Both actions require a note. The listings search API returns available units within the current search that were reviewed within the last 30 days.

## Staff access and browser moderation

From the directory used to launch the API, create a named reviewer. The command prompts for a password without echoing it.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.staff add reviewer-name
```

Open [Staff property review](http://localhost:3000/staff), sign in, and choose a submission from the review queue. Check the listing evidence and record a decision with a note. The review history includes the signed-in reviewer. Replace a password with `python -m bizspot.staff set-password reviewer-name` or disable an account with `python -m bizspot.staff disable reviewer-name`. Both revoke that account’s existing sessions. Staff accounts use the same database path as property submissions.

For a deployment, set `BIZSPOT_STAFF_ORIGIN` on the API to the exact HTTPS origin used by the browser, with no trailing slash. For a local preview on another port, set it to that loopback origin. Configure trusted forwarding at the reverse proxy before opening the service to public traffic. The property and sign-in limits use the client address resolved by the API server, so remove untrusted client-supplied forwarding headers at the edge. [Uvicorn proxy settings](https://uvicorn.dev/settings/#http)

### Package and deploy the pilot

Use the [release stack and deployment guide](docs/DEPLOYMENT.md) to rehearse on loopback or launch on an approved HTTPS host.

### Check a pilot deployment

After configuring the public HTTPS origin and creating a reviewer account, run the check against the same web address staff will use.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.pilot_preflight https://bizspot.example
```

The command checks the live web routes, anonymous staff access, origin enforcement, cookie attributes, dated evidence and analysis follow-up requests without staff credentials. It exits with a diagnostic and nonzero status on failure. By default it expects a ranked café analysis in Pune. Use `--location-id` and `--category` for another pilot place. Ranked results require a valid dataset timestamp within the seven-day scoring limit and whole-number scores from 0 to 100.

Use `--expect limited` to verify a place that should return dated evidence and zero ranked areas. In snapshot mode, the bundled Kalimpong café sample can be checked with `--location-id 1268403 --expect limited`. For a local rehearsal, set the exact local staff origin and pass `--local http://127.0.0.1:3000`.

Run the snapshot suite after refreshing the bundled evidence. Start the API with `BIZSPOT_DATA_MODE=snapshot` and use the web origin that forwards to it. The suite checks ranked Pune café and bakery searches, a nearby Pune café search, and Kalimpong's dated empty café sample. It also verifies the cited answer and public listing search for each result.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.pilot_preflight --local http://127.0.0.1:3000 --snapshot-suite
```

For an authorised HTTPS staging origin, use its web address and omit `--local`. The snapshot suite has fixed locations and expects each response to use saved map evidence. Use the single-location check for a live provider rehearsal.

Before publishing partner inventory, sign in through the deployment and verify trusted forwarding, database backups and rate-limit monitoring. Obtain partner permission and confirm the actual units in the field.

### Check Discover with a screen reader

In `/discover`, type a known place and wait for the match count. Use the arrow keys to review the suggestions and Enter to select one. Repeat with a search that returns no matches and listen for the guidance. Confirm that the selected place stays available.

Run an analysis and listen for its progress and outcome. Follow **Go to area results**, open **Nearby photos**, then press Escape and confirm focus returns to the opener. Repeat on the staging origin with the browser and screen reader used for release testing.

### Measure pilot performance

Run the deployment preflight, then measure the same analysis, question and property-search requests through the web origin.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.pilot_benchmark --local http://127.0.0.1:3033 --samples 12 --concurrency 3
& ./.venv/Scripts/python.exe -m bizspot.pilot_benchmark --local http://127.0.0.1:3033 --location-id 1268403 --expect limited
```

The first command uses Pune cafés. The second checks the bundled unranked Kalimpong snapshot when the API runs in snapshot mode. Use `--location-id` and `--category` to select another covered benchmark. For an approved staging deployment, use its HTTPS origin and omit `--local`.

The JSON report includes median, nearest-rank p95 and maximum times for each request and the full journey, the largest decoded analysis response, and the map evidence dates and states. One warm-up run is excluded. Measurements cover the API through the web proxy. Measure map rendering and external data fetches separately. Pass `--max-journey-p95-ms` to enforce an operator-selected latency target.

### Share analysis references across API workers

Single-worker development keeps references in memory. For multiple Uvicorn workers on one machine, use the same absolute cache path for every worker.

```powershell
$env:BIZSPOT_ANALYSIS_DB = 'D:/private/bizspot/analysis-cache.sqlite3'
& ./.venv/Scripts/python.exe -m uvicorn bizspot.main:app --host 127.0.0.1 --port 8000 --workers 2
```

Use a private local directory. The cache can briefly contain the selected device location for a nearby analysis. Keep it outside the repository and database backups, and use temporary storage where available. References last up to 30 minutes and ranked references expire sooner if their map evidence reaches the freshness cutoff. The cache holds up to 128 results and removes expired entries while the API runs. Run the deployment preflight against the shared-worker configuration.

### Monitor rate limits

Collect warning logs from the API process and filter for the `bizspot_rate_limit` event. Each HTTP 429 from staff sign-in or property submission records the operation, limit scope, retry delay in seconds and UTC timestamp. These events contain no client addresses, account names, credentials, analysis IDs or form data.

Count events by `operation` and `scope`. Use repeated `staff-global` or `submission-global` events to detect impact across the pilot. Track `staff-password-capacity` separately to identify when all password-check slots are busy. Client, account and analysis scopes help narrow the cause. Set the alert window and threshold from observed pilot traffic.

To summarize a saved default API log in PowerShell, run the following command.

```powershell
Get-Content 'D:/private/bizspot/api.log' |
  Where-Object { $_ -match '^\{"event":"bizspot_rate_limit"' } |
  ForEach-Object { $_ | ConvertFrom-Json } |
  Group-Object operation, scope |
  Select-Object Count, Name
```

On a local or staging store, make six sign-in attempts for the same synthetic reviewer in one 15-minute window. The sixth request should return HTTP 429 with `Retry-After`, and the collector should receive a `staff-client-account` event for that response.

### Back up and recover the property store

Run the backup from the API environment or pass `--database` with the live store's absolute path. Choose new filenames in an existing private directory on a filesystem that supports hard links, such as NTFS or ext4. Backups contain private review notes and staff password hashes. Restrict access, keep a copy on separate storage, and keep both files out of Git.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.property_recovery backup "D:/private/bizspot/properties-backup.sqlite3"
& ./.venv/Scripts/python.exe -m bizspot.property_recovery restore "D:/private/bizspot/properties-backup.sqlite3" "D:/private/bizspot/properties-restored.sqlite3"
```

The backup can run while the API is serving requests. Each command checks SQLite integrity and foreign keys before writing the finished file. Review the restored database in an isolated API instance. Sign in again and check review history, partner permissions, pending listings, withdrawals, and staff account changes made since the backup. Reconcile later changes against current records before publishing results. For a cutover, stop the live API, preserve the old database, point `BIZSPOT_PROPERTY_DB` at the verified replacement, and rerun the deployment preflight.

## Import listings from an authorized partner

Get written permission to reuse and publish the feed and keep the permission record in a private file. Register the partner from the same environment as the API. Use the partner's public evidence domain.

```powershell
& ./.venv/Scripts/python.exe -m bizspot.property_feeds register partner-name --name "Partner name" --url "https://broker.example.com/" --authorization-file "D:/private/partner-permission.txt"
```

In **Staff property review**, open **Import partner listings** and upload a JSON array of up to 10 records within the 8 KB request limit. Use the partner's stable unit ID and original timestamp for each record. The required fields and an example are in the [API guide](docs/API.md#partner-batches).

Open the pending unit and record the date and method of a site visit, owner confirmation, or broker confirmation. Confirm availability and enter the checked asking rent. If the rent changed, request an updated partner record before approval. Discover shows the partner report date and field check date separately. The review and field check must both be within 30 days for an available unit to appear.

To stop publishing an entire feed, run `python -m bizspot.property_feeds disable partner-name`. For a single unit, use **Withdraw** in staff review.

## Compare areas

Run an analysis and choose **Compare areas**. Select two cells to compare their scores, ranks, evidence coverage, and underlying factors. In the Decision Lab, give one factor double weight to see how the existing evidence would change the ordering. Use the cell links to inspect the baseline map and source records.

## Ask about an analysis

The [analysis questions API](docs/API.md) accepts a current analysis reference and returns answers with the map data date and relevant OpenStreetMap records. Common questions work locally, and OpenRouter can interpret other phrasings when configured. If an analysis reference expires, run the analysis again.

## Save a location report

After an analysis, optionally select an area and choose **View report**. The preview includes up to six ranked areas, the selected area’s score and evidence, data dates, and source links. Choose **Print or save PDF**, then select the PDF destination in your browser’s print dialog. Reports are generated in the browser from the current baseline analysis. No additional data request is made.

## On-Site Checks

Run an analysis, select an area, and choose **On-Site Check**. Open **Map records to check on site** for the area's centre, current dataset date and the individual records behind its counts. Record an in-person visit in IST, including observed places, a timed foot-traffic count, an asking-rent quote and its source, or notes on missing, closed, or duplicate places. The latest saved check stays in the current browser for that area and business criteria. If you change which customer locations or similar businesses a custom analysis counts, that combination has its own check. Earlier custom checks without these criteria stay in **Saved On-Site Checks** and the CSV. After the first save, open **Saved On-Site Checks** to review prior observations without running a new analysis. For place counts, record whether you checked the full 600 m area or only part of it. Edits keep the map date, mapped counts, and ranked or unranked status saved with the original check. Choose **Start a new check** to record a later visit against the current analysis. Select the same area and choose **View report** to print or save the check alongside the current map evidence.

The **Map and on-site counts** table shows the saved map count beside what you saw, with the difference calculated as seen minus mapped. A dash marks an unavailable count or comparison. The same table appears in the printable report.

Open **Saved On-Site Checks** and choose **Download checks (CSV)** to review visits in a spreadsheet. The download includes visit times in IST, original map dates, counts and ranking status, customer location types, custom-business map tags, observations, and notes. The report and CSV show count differences only when the visit covers the full 600 m area and both counts are available. Missing export values appear as blanks, and recorded zeros are kept.

## Check the build

- Install `./apps/api[dev,extract]` for the full API suite, including the OpenStreetMap import tests. In `apps/api`, run `python -m pytest`, `python -m ruff check bizspot migrations ../../tests/api`, and `python -m ruff format --check bizspot migrations ../../tests/api` using the virtual environment.
- In `apps/web`, run `npm run lint`, `npm run typecheck`, `npm run build`, and `npm run format:check`.
- In `apps/web`, run `npx playwright install chromium` once, then `npm run test:e2e`. These tests intercept tile and API calls. To reuse an active dev server, set `BIZSPOT_E2E_URL` to its local URL.

## Refresh dated map evidence

Run `python -m bizspot.refresh_region` with a PBF, its publisher checksum and boundary, and the selected GeoNames IDs. Review the preset and custom candidates and their comparison report before publishing. Run `python -m bizspot.audit_coverage --output district-coverage.json` to see searchable places by district and where bundled preset evidence can support rankings. The report includes separate refresh deadlines for preset and custom-business snapshots, the specific ranking evidence gaps by category, and independent alternative sample candidates for districts without rankings. Pass it to `refresh_region --renew-from-audit` to renew the same windows from a newer extract. [Verified refresh instructions](docs/DATA_SOURCES.md#prepare-a-verified-regional-refresh) · [District audit instructions](docs/DATA_SOURCES.md#audit-district-level-scoring-coverage)

## What the scores use

Requirement extraction uses OpenRouter when configured and falls back to local rules. Review the proposed filters before analysis. Scores use nearby mapped institutions, similar businesses and public transit. Areas with too little recent data stay unranked. Scores help shortlist areas for a visit. Foot traffic and rents require local verification. Investment, rents and property preferences are collected for review. Reviewed property submissions can include asking rent and supporting evidence. Contracted rents still require separate confirmation. The preview is available while the current analysis is open. See [current progress](docs/PROGRESS.md), [data sources](docs/DATA_SOURCES.md), and [scoring](docs/SCORING.md).
