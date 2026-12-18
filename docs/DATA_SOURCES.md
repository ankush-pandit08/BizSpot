# Data sources and permissions

| Source | Use | Attribution and limits |
| --- | --- | --- |
| [OpenStreetMap via Private.coffee Overpass](https://overpass.private.coffee/) | Bounded query around the selected place for mapped businesses, schools, offices, healthcare and transit | [OpenStreetMap contributors, ODbL 1.0](https://www.openstreetmap.org/copyright). The operator permits commercial use and asks clients to limit concurrency and identify themselves. No registration or API key is required. |
| [OpenStreetMap via Dresel Asia Overpass](https://ovp.dresel.systems/en/) | Backup for the same bounded searches across India | ODbL 1.0. Free, with no API key. The operator permits commercial use under its fair-use policy. Use for low-volume traffic. [Provider FAQ](https://ovp.dresel.systems/en/faq.html) |
| [Geofabrik’s Western Zone extract](https://download.geofabrik.de/asia/india/western-zone.html) | Dated OpenStreetMap source for offline subsets in Kalyan, Pune, Nashik, and Igatpuri | OpenStreetMap contributors, ODbL 1.0. The regional file supplies the OSM replication date. Snapshots retain supported tags and names. |
| [OpenStreetMap standard raster tiles](https://operations.osmfoundation.org/policies/tiles/) | Low-volume, interactive development basemap | Visible attribution, browser Referer and HTTP caching. No bulk or offline tile downloads. Automated tests intercept all tiles. Review capacity and configure a suitable tile provider and matching attribution before a public rollout. |

The API deduplicates matching searches, handles up to two live searches at a time per process, caches successful evidence for six hours, and waits three minutes before retrying a search whose live requests failed. Only fixed geographical bounds and OSM tags reach it. The response includes importer time, provider dataset timestamp, queried extent, sample size, and an OSM entity link for each place. The date a business last existed or was visited is unknown.

The local pilot example sets `BIZSPOT_OVERPASS_FALLBACK_URL=https://ovp.dresel.systems/api-as/interpreter`. Leave it blank for deployments that do not use a backup, or set it to another approved endpoint. A failed primary request or a primary dataset older than seven days can try the backup within the same 23-second live-query budget, with up to 12 seconds for the primary when both are configured. A valid empty live sample within seven days ends the lookup and retains its source and date. When neither endpoint returns recent evidence, the API checks available cached evidence and dated snapshots. When only older data is available within the 30-day limit, the API returns dated observations with zero scores. The returned source and dataset date describe the evidence actually used. Use an endpoint authorised for the expected traffic and location queries. Dresel is a privately run service without an availability guarantee. When it serves a backup request, it receives the search bounds and selected OpenStreetMap tags. Its operator documents 14-day retention of query and connection logs. [Dresel privacy notice](https://ovp.dresel.systems/en/impressum.html) · [Overpass deployment guidance](https://dev.overpass-api.de/overpass-doc/en/preface/commons.html)

Capture a fallback from the project root with `python -m bizspot.capture data/kalyan-YYYY-MM-DD.json` after creating `data/` and entering the virtual environment. The command preserves query identity, provider timestamp, retrieval time and required source tags. Keep OpenStreetMap attribution and ODbL licensing on any redistribution. Use `BIZSPOT_SNAPSHOT_PATH` to load a timestamped fallback and `BIZSPOT_DATA_MODE=snapshot` to start without live POI requests. Basemap tiles are independent of the fallback file.

To regenerate from Geofabrik, install `apps/api[extract]` in the virtual environment, then run `python -m bizspot.import_extract <western-zone.osm.pbf> <new-snapshot.json>`. The importer uses node coordinates and the midpoint of each matching way’s bounding box. It keeps only in-bounds points and names and drops unrelated tags.

No external listing feed, contracted rent, footfall, or population provider is connected in this phase. Absence of a mapped place only describes the query results.

## Map appearances and photos

- **Streets** uses the configured raster basemap. **Satellite** uses the 2016–2017 EOxCloudless Sentinel-2 mosaic under CC BY 4.0. **Terrain** uses EOX Terrain Light with its linked data and rendering credits. **Evidence only** hides the raster background. MapLibre requests tiles for the active layer and overzooms satellite and terrain beyond their source details. [EOxCloudless licence and fair-use guidance](https://cloudless.eox.at/documentation/faq) · [EOX Maps attribution](https://maps.eox.at/)
- **Street photos** uses KartaView’s public nearby photo endpoint on demand. The API sends only the coordinates of the selected map spot for this lookup, accepts processed public frames within 500 m, and returns up to 12. The photo viewer shows capture dates when available and links the CC BY-SA 4.0 licence and the source frame. Coverage and dates vary by spot. [KartaView photo API](https://kartaview.org/doc/photos) · [KartaView terms](https://kartaview.org/terms)
- **Open Google Street View** uses an external Maps URL for the selected spot or current frame’s coordinates. Availability is determined by Google Maps. The app uses no Google Maps API key for this link. [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started#street-view-action)

## India location catalog and snapshots

The local SQLite catalog is adapted from GeoNames `IN.zip`, `admin1CodesASCII.txt`, and `admin2Codes.txt` under CC BY 4.0. It supplies place names, coordinates, and linked administrative labels. Some second-level labels describe a division. Population values help sort matches with the same name. The scoring evidence comes from OpenStreetMap. [GeoNames data and attribution](https://www.geonames.org/export/)

The bundled snapshots are available under the ODbL. The six Geofabrik extracts that support the bundle are current to 14 December 2026 at 02:50:59 IST. Other places can query Overpass without an API key. Each ranked area needs recent source data with a nearby potential customer location and at least one similar mapped business. A zero count records an evidence gap. [Geofabrik India extracts](https://download.geofabrik.de/asia/india/index.html)

Set `BIZSPOT_SNAPSHOT_DIR` to a directory of snapshots named by GeoNames ID. Capture from a connected Overpass endpoint with `python -m bizspot.capture data/1275339.json --location-id 1275339`, or import a local PBF with `python -m bizspot.import_extract INPUT.pbf OUTPUT.json --location-id ID --source-url SOURCE_URL`. The input extract must cover the selected grid and provide its replication timestamp or published UTC release time.

## Prepare a verified regional refresh

Install the API's `extract` extra. Download a dated OpenStreetMap PBF, its publisher checksum file, and the matching GeoJSON coverage boundary. Run the refresh from the API virtual environment. Use a new destination with an existing parent. The command accepts publisher MD5 and SHA-256 files that begin with the digest.

The Northern sample used these GeoNames IDs. Use the Northern Zone release and coverage files from the provider. [Geofabrik Northern Zone](https://download.geofabrik.de/asia/india/northern-zone.html)

```powershell
$placeIds = 1273294, 1270642, 1269515, 1268865, 1279159, 1274746, 1278710, 1264728, 1256237, 1260637, 1262111, 1255634, 1264976
$placeFlags = foreach ($placeId in $placeIds) {
    '--location-id'
    "$placeId"
}
python -m bizspot.refresh_region northern-zone-261201.osm.pbf northern-zone-261201.osm.pbf.md5 northern-zone.geojson northern-candidate --source-url https://download.geofabrik.de/asia/india/northern-zone.html @placeFlags
```

The command checks the complete evidence window against the extract boundary and any exclusion holes. It scans the verified extract once and generates preset and custom snapshots together. Review `comparison.json` for before-and-after preset ranks and observation counts, the source date, and the ranking eligibility deadline. The baseline uses the API's configured preset snapshots. A verified window with zero supported observations produces an empty snapshot with a source and date. The dashboard labels it as insufficient evidence and leaves every area unranked.

The output contains `snapshots/`, `custom-snapshots/`, and an attribution notice. Keep existing ID-named snapshots you still serve when publishing reviewed candidates. Then rerun the national audit and spot-check the API.

## Renew an installed regional batch

Generate a current coverage audit, then download the region’s new PBF, matching checksum, and GeoJSON boundary. Use the same source URL recorded in the audit.

```powershell
python -m bizspot.audit_coverage --output district-coverage.json
python -m bizspot.refresh_region western-zone-latest.osm.pbf western-zone-latest.osm.pbf.md5 western-zone.geojson western-renewal --source-url https://download.geofabrik.de/asia/india/western-zone.html --renew-from-audit district-coverage.json
```

The command keeps the preset and custom location lists separate, checks every window against the boundary, and requires a dataset timestamp later than the latest matching batch in the audit. Resolve unknown and unavailable snapshot IDs before using this mode. Review the preset comparison and any `custom_only_locations` before installing the candidate. Keep the existing path for a legacy Kalyan file you still serve. Install the candidate at the configured snapshot paths. New searches detect replaced, added, and removed files automatically.

## Refresh and audit a group of places

Install the `extract` extra and download a dated OpenStreetMap PBF. Check the provider's published checksum and confirm that its coverage polygon fully contains each requested evidence window, including the buffer around the scoring grid. Obtain the GeoNames IDs from place search. Run the importer with a new output directory whose parent already exists.

```powershell
python -m bizspot.import_extract western-zone-latest.osm.pbf data/western-refresh --batch --location-id 1259229 --location-id 1261731 --location-id 1269810 --location-id 11184478
```

The command scans the extract once for Pune, Nashik, Igatpuri, and Ralegan Siddhi. The example uses Geofabrik's Western Zone source URL by default. Pass `--source-url` for a different recognized extract, and pass `--source-timestamp` with the published UTC timestamp only if the PBF lacks a replication timestamp. Review `coverage.json` for source dates, evidence bounds, mapped record counts, and ranked and total cells per category under the current scoring version. An empty window appears in the audit with no snapshot. Datasets older than seven days yield zero ranked cells, and those older than 30 days fail import. The command stages the batch before publishing the directory and refuses to overwrite an existing one.

Set `BIZSPOT_SNAPSHOT_DIR` to the audited directory and restart the API to activate it. When this variable is set, include any existing ID-named snapshots you want to keep serving in that directory. Set `BIZSPOT_DATA_MODE=snapshot` for an offline POI check. The audit describes map coverage as of the source date. On-Site Checks are needed to verify businesses, access, and operating status.

## Audit district-level scoring coverage

From the repository root, use the API virtual environment to generate a UTF-8 JSON report.

```powershell
python -m bizspot.audit_coverage --output district-coverage.json
```

The audit uses the configured preset snapshots, including the legacy Kalyan fallback. Use `--snapshot-dir` or `--kalyan-snapshot` to review another local set. It lists searchable place counts by GeoNames region and district or division label, snapshot freshness, the evidence source and bounds, and ranked-cell counts for café, pharmacy, and grocery. Unlabeled places have their own rows. Districts without a ranked sample get a candidate place based on the largest catalog population. Empty batch windows remain recorded in the specific batch's `coverage.json`.

The report’s `preset_refresh_plan` and `custom_refresh_plan` group their files by provider and dataset timestamp. Each group lists its places, seven-day ranking cutoff, and whether it is due or expired. The default lookahead is two days. Use `--refresh-within-days 3` to plan three days ahead. Both plans list unavailable snapshot IDs. The custom plan lists unknown IDs separately and includes valid dated empty windows and places covered only by the custom bundle. Use `--custom-snapshot-dir PATH` to examine a candidate custom bundle.

The district ranking totals cover preset map windows. The custom refresh plan checks file validity and age without calculating a score for an individual business idea. A district with one ranked sample can still contain many places with unknown coverage. A recent snapshot can still lack the local observations needed by a category. [Latest district audit summary](PROGRESS.md#india-map-evidence-renewal-on-14-december)

## Sample smaller places

Use the national audit to find named GeoNames district or division groups without any bundled preset sample. The first small-place batch chose one fully covered window per group from places with a positive catalog population of at most 5,000. Selection rotated between states in each extract. The catalog population helps select a sample. The estimate carries no census or formal rural classification.

Recheck the provider checksum before reusing a downloaded extract. A matching checksum preserves the original dataset timestamp and its existing ranking deadline. Use `refresh_region` with the reviewed GeoNames IDs and compare the results with the existing audit.

The reviewed small-place IDs are listed below. The Eastern refresh also used `1268403` for Kalimpong’s verified empty preset.

- Central used `13353596`, `10705653`, `10467925`, `1261806`, `1259639`, `10722311`, `6995745`, `1274824`, `10676952`, `1278400`, `1279195`, `1272453`.
- Eastern used `13156912`, `13353392`, `13494556`, `1260038`, `13156911`, `11626003`, `1276062`, `13715572`, `11725245`, `11638946`, `1258752`, `1272625`.
- North-eastern used `1276788`, `13156819`, `13494530`, `10303668`, `12523544`, `8430502`, `12523851`, `1260769`, `13494529`, `12523320`, `13494540`, `1257976`.

The 10 December North-Eastern expansion used an existing checksum-verified extract. It selected six places with catalog populations of 1–5,000 (`12519333`, `12519356`, `13156818`, `8740192`, `1266821`, `1261173`) and one town per state with a catalog population of 5,001–25,000 (`1268902`, `1263522`, `1263255`, `7701509`, `1266258`, `12523494`, `1268622`). All 13 windows cover distinct district or division groups that lacked a bundled preset sample and are included in both bundles. Three preset windows verified zero mapped records, while Kailashahar returned two ranked pharmacy areas. [Geofabrik North-Eastern Zone extract](https://download.geofabrik.de/asia/india/north-eastern-zone.html)

## Shared snapshot coverage

When a named place lacks recent live evidence and a recent snapshot of its own, the API can reuse one overlapping preset or custom snapshot. A recent overlapping window can take priority over an older window for the exact place. It clips the records and published source bounds to the search overlap, preserving the source date and attribution. Each cell needs full coverage within 600 metres before its observations can affect a score. If the snapshot covers none of those neighbourhoods, the results explain the coverage gap. Use the national district audit to report directly bundled windows and their rankings.

## Custom business queries

A custom idea uses documented OpenStreetMap tag matches, the selected customer-place types, and transit in the same bounded window. The provider tries live Overpass first, then a compatible dated custom snapshot. The live response keeps each selected competitor tag key and the keys used for customer-place and transit evidence. The API applies the selected tag values and customer-place types when it builds the map. The first bundle covers Ahmedabad, Igatpuri, Kalyan, Mumbai, Nashik, Pune, Surat, and Vadodara. The North-Eastern, Southern, and Eastern batches evaluate the same local windows for preset and custom snapshots. The Eastern source also covers Kalimpong, with a custom window and a preset snapshot that records the verified empty result. [Eastern Zone extract](https://download.geofabrik.de/asia/india/eastern-zone.html) The original preset snapshots use a narrower tag set. The Groq proposal supplies search criteria. The displayed places and source dates come from OpenStreetMap. [OSM feature tags](https://wiki.openstreetmap.org/wiki/Map_features)

To refresh custom fallback data, verify a dated extract and run the existing batch importer with `--custom`. Its output contains the raw tags needed to replay different businesses within each location’s window. Put the generated directory in `BIZSPOT_CUSTOM_SNAPSHOT_DIR` for a local override. The custom format uses its own bounds signature and the same date and size checks.

```powershell
python -m bizspot.import_extract western-zone-latest.osm.pbf data/western-custom --batch --custom --location-id 1259229 --location-id 1279233
```

## Refresh the place catalog

To refresh the place index, download the three upstream files. With the API installed in the virtual environment, run `python -m bizspot.build_place_catalog IN.zip admin1CodesASCII.txt apps/api/bizspot/data/india-places.sqlite3 --districts admin2Codes.txt` from the repository root. The importer rebuilds the read-only index and keeps GeoNames IDs, including the IDs used by the bundled evidence snapshots. [GeoNames dump](https://download.geonames.org/export/dump/)

## Nearby searches

The browser requests device location after an explicit action. The API uses those coordinates to place candidate centres within the requested radius. The OpenStreetMap lookup uses a padded rectangle snapped outward to a common grid. A dated snapshot can cover all or part of the window. The API considers the seven-day cutoff before preferring complete coverage and clips fallback evidence to the overlap with the search. Only cells with a fully covered 600-metre neighbourhood are eligible to be ranked. Exact device coordinates are kept in the open dashboard and are supplied to BizSpot on nearby analysis. Groq receives the plan text when autofill runs. For typed analysis questions that need classification, BizSpot sends the question text without attaching the analysis, map records, or device coordinates.

The approximate India service polygon is derived from Natural Earth’s public-domain 1:10m India point-of-view country layer. GPS searches use it to limit suggestions and evidence to the service area. The place catalog remains available for manual search. [Natural Earth country data](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-0-countries/) · [Source GeoJSON](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_0_countries_ind.geojson)

## Free sources for city expansion

| Source | Use in BizSpot |
| --- | --- |
| [Geofabrik OpenStreetMap extracts](https://download.geofabrik.de/asia/india/western-zone.html) | Build dated city snapshots locally with no API key. Audit each city's coverage before enabling ranking. |
| [Overpass](https://overpass.private.coffee/) | Run bounded OSM queries with no registration. Keep request volume low and provide a snapshot fallback for outages. |
| [Overture Places](https://docs.overturemaps.org/getting-data/) | Compare point-of-interest coverage within city bounds. Keep [source attribution and license information](https://docs.overturemaps.org/attribution/#places) with each dataset, and check for overlap with OSM before combining counts. |
| [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) | Open an external place search or directions without an API key. |

Google Places is a discovery option subject to its terms. The [standard terms](https://cloud.google.com/maps-platform/terms) restrict creating derived content and explicitly cite point-in-polygon analysis with Places coordinates. The [service-specific terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) also distinguish Places API from the Places UI Kit when displaying content with a non-Google map. The scoring pipeline needs a dataset whose terms allow the intended analysis.


## Submitted commercial properties

BizSpot accepts owner- or broker-submitted units with a public evidence link. A trusted operator checks the unit address, map pin, vacancy, asking rent and permission before approving a listing. The public card displays the latest review date and evidence link. Photo links open on request. A business contact is published only with recorded permission. Verification notes stay with the operator. The property workflow opens submitted evidence links on request. Availability and asking rents can change and should be confirmed with the listed source. No external listing feed is currently connected.

Operators can register a partner with written reuse and publication permission and import dated JSON batches shared by that partner. Imported units need a dated confirmation of rent and availability, with a recorded visit or direct owner or broker confirmation. Discover shows the partner, the source report date and the field check date separately. Staff can withdraw individual units, and operators can disable the entire source. Partner property records are handled independently of the map evidence and ranking.
