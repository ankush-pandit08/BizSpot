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

The bundled snapshots are available under the ODbL. The six Geofabrik extracts that support the bundle are current to 21 December 2026 at 02:51:20 IST. Other places can query Overpass without an API key. Each ranked area needs recent source data with a nearby potential customer location and at least one similar mapped business. A zero count records an evidence gap. [Geofabrik India extracts](https://download.geofabrik.de/asia/india/index.html)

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

The audit uses the configured preset snapshots, including the legacy Kalyan fallback. Use `--snapshot-dir` or `--kalyan-snapshot` to review another local set. It lists searchable place counts by GeoNames region and district or division label, snapshot freshness, the evidence source and bounds, and ranked-cell counts for café, pharmacy, and grocery. Unlabeled places have their own rows. Districts without a ranked sample get a candidate place based on the largest catalog population. For districts with existing samples, the audit selects the largest GeoNames settlement whose padded window does not intersect any of those sampled windows. A null candidate means no independent catalog window was found. Check the extract boundary before importing an alternative. Empty batch windows remain recorded in the specific batch's `coverage.json`.

Each preset sample reports `ranking_limit` and a mutually exclusive `cell_evidence` count for all grid cells: ranked, unavailable, stale, outside coverage, empty sample, missing both required signals, missing customer locations, or missing similar businesses. District category summaries combine these counts and report `evidence_gap`. `signals_not_colocated` indicates that the two required signals occur in separate assessed cells. `district_evidence_gaps` totals the labeled groups by category at national and regional levels. These are counts of sampled map evidence. Missing map records require additional sources or site visits to establish the actual conditions.

The report’s `preset_refresh_plan` and `custom_refresh_plan` group their files by provider and dataset timestamp. Each group lists its places, seven-day ranking cutoff, and whether it is due or expired. The default lookahead is two days. Use `--refresh-within-days 3` to plan three days ahead. Both plans list unavailable snapshot IDs. The custom plan lists unknown IDs separately and includes valid dated empty windows and places covered only by the custom bundle. Use `--custom-snapshot-dir PATH` to examine a candidate custom bundle.

The district ranking totals cover preset map windows. The custom refresh plan checks file validity and age without calculating a score for an individual business idea. A district with one ranked sample can still contain many places with unknown coverage. A recent snapshot can still lack the local observations needed by a category. [Latest district audit summary](PROGRESS.md#evidence-gap-diagnosis-and-independent-district-sampling-on-22-december)

## Sample smaller places

Use the national audit to find named GeoNames district or division groups without any bundled preset sample. The first small-place batch chose one fully covered window per group from places with a positive catalog population of at most 5,000. Selection rotated between states in each extract. The catalog population helps select a sample. The estimate carries no census or formal rural classification.

Recheck the provider checksum before reusing a downloaded extract. A matching checksum preserves the original dataset timestamp and its existing ranking deadline. Use `refresh_region` with the reviewed GeoNames IDs and compare the results with the existing audit.

The reviewed small-place IDs are listed below. The Eastern refresh also used `1268403` for Kalimpong’s verified empty preset.

- Central used `13353596`, `10705653`, `10467925`, `1261806`, `1259639`, `10722311`, `6995745`, `1274824`, `10676952`, `1278400`, `1279195`, `1272453`.
- Eastern used `13156912`, `13353392`, `13494556`, `1260038`, `13156911`, `11626003`, `1276062`, `13715572`, `11725245`, `11638946`, `1258752`, `1272625`.
- North-eastern used `1276788`, `13156819`, `13494530`, `10303668`, `12523544`, `8430502`, `12523851`, `1260769`, `13494529`, `12523320`, `13494540`, `1257976`.

The 10 December North-Eastern expansion used an existing checksum-verified extract. It selected six places with catalog populations of 1–5,000 (`12519333`, `12519356`, `13156818`, `8740192`, `1266821`, `1261173`) and one town per state with a catalog population of 5,001–25,000 (`1268902`, `1263522`, `1263255`, `7701509`, `1266258`, `12523494`, `1268622`). All 13 windows cover distinct district or division groups that lacked a bundled preset sample and are included in both bundles. Three preset windows verified zero mapped records, while Kailashahar returned two ranked pharmacy areas. [Geofabrik North-Eastern Zone extract](https://download.geofabrik.de/asia/india/north-eastern-zone.html)

The 21 December Western Zone expansion selected one fully covered candidate in each of 68 previously unsampled district or division groups. It also selected eight smaller settlements in Gujarat and Maharashtra from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed Western extract; the combined district audit confirms that earlier scores were preserved.

- Dadra and Nagar Haveli and Daman and Diu: 1256259, 13665129, 1272502.
- Goa: 1260607, 1263494.
- Gujarat: 1278715, 1278685, 1262958, 1260777, 1276100, 1276032, 1275218, 1274285, 1261066, 1273687, 1253237, 1271715, 1269317, 1268773, 1262292, 1271717, 1264389, 1253591, 1262775, 1258819, 1275610, 1260173, 1259395, 1271107, 1258847, 1270099, 1255349, 1253074, 1279213, 7279741, 1264907, 13157047, 12501480, 1276653.
- Maharashtra: 1279228, 1279105, 1278718, 1278149, 1276191, 1275539, 1267084, 1274693, 1272691, 1271558, 1270990, 1270072, 1269407, 1269395, 1266285, 1265014, 1272866, 1275248, 1262180, 1261977, 1261931, 1261012, 1253133, 1260341, 1260434, 1258338, 1257416, 1257055, 1256968, 1256436, 1252942, 1252908, 1252770, 10453057, 10214279, 1273397, 1256959.

## Supplementary locality search

The GeoNames SQLite index remains unchanged. The separate `osm-localities.json` file adds 12 place-labelled OpenStreetMap nodes around Navi Mumbai from the checksum-verified Western Zone extract dated 21 December 2026 at 02:51:20 IST. Existing GeoNames identifiers remain stable. A supplementary locality ID is 100,000,000,000 plus its OSM node ID. For example, Turbhe uses node 7817299730 and application ID 107817299730. Municipal search aliases support Navi Mumbai qualifiers for the associated existing places. The file retains each node ID, source date and coordinate. Unknown population values are kept out of population estimates. [Turbhe record](https://www.openstreetmap.org/node/7817299730) · [OpenStreetMap attribution](https://www.openstreetmap.org/copyright)

The direct preset and custom windows cover Thane, Navi Mumbai, Vashi, Kopar Khairane, Airoli, Ghansoli, Kharghar, Belapurpada, Turbhe, Turbhe Village, Sanpada, Sanpada Village, Rabale Village, MIDC - Rabale, Juinagar, Digha, Nerul East and West and Seawoods East and West. Renewal uses the same Western source and preserves both the GeoNames-based and supplementary OSM-based window memberships.

The 21 December Central Zone expansion selected one fully covered candidate in each of 136 previously unsampled district or division groups. It also selected eight smaller settlements in Chhattisgarh, Madhya Pradesh, Uttar Pradesh and Uttarakhand from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed Central extract; the combined district audit confirms that earlier scores were preserved.

- Chhattisgarh: 1276084, 1276478, 1275700, 10781410, 1275971, 1258857, 1271464, 1274837, 1269177, 1267174, 1266216, 1266122, 1277769, 12495083, 1278869, 1262484, 1261870, 1259005, 1258831, 1257673, 1257242, 1278827, 1268031, 10704031, 10719792.
- Madhya Pradesh: 1279299, 1258815, 1278297, 1256854, 1276389, 1275926, 1275068, 1277661, 1274337, 1274304, 1273587, 1273403, 1273066, 1272892, 1272540, 1270711, 1270375, 1269053, 1262395, 1259239, 1266928, 1263834, 1262771, 1261754, 1263949, 1260454, 1258342, 1258182, 1275762, 1256913, 1256826, 1256739, 1256593, 1256451, 1256693, 1256369, 7279754, 1257845, 1254534, 1253200, 1260600, 1254732.
- Uttar Pradesh: 1279017, 1255024, 1271458, 1278708, 1278152, 1271976, 1277044, 1277799, 1258380, 1277525, 1277013, 1276736, 1270576, 1275679, 1275163, 1275120, 1261641, 1262634, 1273193, 1277397, 1258352, 1259686, 1276574, 1259064, 1258599, 1257806, 1255491, 1253747, 1271992, 1271912, 1271942, 1271885, 6954929, 1271306, 1271308, 1270996, 1270927, 1270393, 1270370, 1270216, 1269135, 1269006, 1268011, 1268962, 1267588, 1257268, 1265242, 12032137, 1267995, 1265157, 1264359, 1263311, 1263214, 1262995, 1262801, 1262332, 1257540, 1267115, 1256671, 1275921, 1256728, 1277232, 1255969, 1258207, 1278083, 10564658, 1257599.
- Uttarakhand: 1278974, 1268814, 1270351, 1270498, 1259503, 1258003, 8740322, 1253628, 1272145, 1268513.

The 21 December Northern Zone expansion selected one fully covered candidate in each of 108 previously unsampled district or division groups. It also selected eight smaller settlements in Haryana, Himachal Pradesh, Punjab and Rajasthan from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed Northern extract; the combined district audit confirms that earlier scores were preserved.

- Delhi: 1267696, 1261481, 12069922, 10263153, 10263232, 1261913.
- Haryana: 1278860, 1275899, 1274571, 1271951, 1271934, 1270022, 1277835, 1268907, 1268593, 1267708, 1254657, 1261772, 1271881, 6690108, 1260476, 1258178, 1258076, 1256052, 1255744, 1252797, 10152486, 1257879.
- Himachal Pradesh: 1275631, 1274848, 1270454, 1252788, 1265709, 1272832, 1265376, 1263862, 1262151, 1255850, 1253782, 1273954, 1252714.
- Jammu and Kashmir: 1278667, 1430991, 1277358, 1277085, 1272476, 1271729, 1269321, 1267486, 1266475, 1265734, 10002798, 1260618, 1167718, 1258715, 1267448, 1258891, 1257545, 1256414, 1253956.
- Ladakh: 1260942.
- Punjab: 6992326, 1276895, 1276070, 1265973, 10733738, 1279403, 1271883, 1276720, 1269937, 1268782, 1259827, 1264111, 1263622, 1262951, 1262578, 1260137, 1260107, 1257951, 1257402, 1261598, 1254868, 1256676, 1272546.
- Rajasthan: 1278946, 1277214, 1277084, 1276901, 1276128, 1275960, 1275665, 1275103, 1274040, 1255560, 1273369, 1272805, 1272201, 1271685, 1270407, 1269507, 1269392, 1269027, 1268936, 1270090, 1266049, 1262216, 1260716, 1259338, 1258797, 1256949, 1256320, 1279394, 1254241, 1253986, 1256889, 1254538.

The 22 December North-Eastern Zone expansion selected one fully covered candidate in each of 87 previously unsampled district or division groups. It also selected five smaller settlements in Assam, Manipur, Meghalaya and Tripura from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed North-Eastern extract; the combined district audit confirms that earlier scores were preserved.

- Arunachal Pradesh: 1270167, 1255236, 12524323, 1260206, 1260404, 1252715, 8431490, 1254709, 9794231, 1255235, 11184668, 1256871, 12165950, 1254832, 1266668, 9782260, 8432290.
- Assam: 11184586, 13156837, 1276867, 8541454, 1275321, 1255788, 1276728, 1256287, 1263787, 7302857, 1272694, 1270543, 1271050, 1270530, 1269993, 1272525, 1261181, 1264231, 7302854, 1261163, 1256388, 1254710, 1255031, 1254432, 11184398, 11185171, 13156801, 1265240.
- Manipur: 9782490, 1256610, 11875582, 1268567, 1257693, 1268086, 1255234, 1254262, 1252851, 1255056, 1253904, 1262863.
- Meghalaya: 1254244, 1264285, 11184460, 1261208, 1258048, 1258480, 1254046, 1268810, 1261205, 1253791.
- Mizoram: 1261468, 12523346, 1264986, 1257771, 12572558.
- Nagaland: 12523443, 1272552, 11184230, 1262824, 1254574, 12523425, 12523508, 1254148, 1254133, 1252840.
- Sikkim: 1271631, 1270577, 1263776, 1262029.
- Tripura: 1253987, 12523317, 1272852, 1275484, 1276502, 1278897.

The 22 December Eastern Zone expansion selected one fully covered candidate in each of 84 previously unsampled district or division groups. It also selected eight smaller settlements in Bihar, Jharkhand, Odisha and West Bengal from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed Eastern extract; the combined district audit confirms that earlier scores were preserved.

- Bihar: 1278446, 1278334, 1278148, 1277289, 1276609, 1278483, 1276300, 1273491, 1270965, 1269291, 1269557, 1276371, 1267480, 1267189, 1266489, 1264735, 1264570, 1261631, 1276393, 1259166, 1262710, 1257086, 1257804, 1257551, 1256698, 1256597, 1255927, 1274353, 1255983, 1270525, 10834734, 1262318.
- Jharkhand: 1275362, 1274536, 1272979, 1272237, 1271493, 1271175, 1270722, 1269298, 1266622, 1268775, 1264839, 1260824, 1273626, 1274928, 1258686, 1257794, 1275984, 1256246, 11645204, 1276919.
- Odisha: 1278593, 1277643, 1276686, 1276325, 1277599, 1273246, 1272780, 1260393, 12522807, 1268977, 1267283, 7279597, 1276023, 1264075, 1276942, 1261162, 1277514, 1258289, 1257542, 1255763, 1258315, 1268285, 1274822.
- West Bengal: 1277264, 1266436, 1277508, 1256525, 1256409, 1269388, 1268990, 1269723, 1277820, 1256639, 1276058, 1266976, 1259163, 1348843, 1259009, 8986098, 1268566.

The 22 December Southern Zone expansion selected one fully covered candidate in each of 133 previously unsampled district or division groups. It also selected ten smaller settlements in Andhra Pradesh, Karnataka, Kerala, Tamil Nadu and Telangana from two positive catalog-population bands, at least 12 km from the corresponding district sample. All received both preset and custom snapshots. The source date and checksum match the renewed Southern extract; the combined district audit confirms that earlier scores were preserved.

- Andaman and Nicobar: 12524333, 1272607, 1259385.
- Andhra Pradesh: 1278688, 1278672, 1264621, 1274106, 1274033, 1258932, 1272051, 1270668, 1268561, 1263898, 1264637, 1265491, 1253184, 1261927, 1261529, 1261848, 1260222, 1261045, 1270079, 1255647, 1254360, 1253084, 1275947, 1273800, 12261431, 1262196.
- Karnataka: 1277936, 1276509, 1272473, 1276533, 1275701, 1275738, 1274821, 1274129, 1274220, 1274056, 1263780, 1273368, 1269920, 8740017, 1270752, 1270239, 1258474, 1258109, 1271662, 1263814, 1259012, 1258744, 1256515, 1254089, 1253952, 1267635, 1269935, 1252822, 1278117, 1257698.
- Kerala: 1278985, 1254780, 1259091, 1265911, 1265873, 1268015, 1259411, 1260728, 1254335, 1254163, 1254187, 10878438, 11002689.
- Lakshadweep: 1267390.
- Puducherry: 1267887.
- Tamil Nadu: 1269102, 1260692, 1261473, 1272847, 1272013, 12165956, 1268159, 1262204, 1267648, 1269934, 1264521, 1263247, 1262260, 8223943, 1253993, 1259896, 1259297, 1258451, 1260387, 1257629, 1267885, 1268707, 1278983, 1278840, 1263659, 8629640, 1254388, 1254361, 1278815, 1254348, 1254327, 1253286, 1253166, 1255947, 11563177, 1269796.
- Telangana: 1279344, 7302847, 1269562, 1269256, 12522576, 1271819, 1268259, 1267755, 1267076, 8541672, 1264409, 1264407, 1263936, 1263230, 1265767, 12165955, 1262230, 1262067, 1261823, 1261288, 1261258, 1258662, 1256039, 7302826, 7302856, 1256377, 1255344, 1255004, 1252956, 1261760, 1275848, 1445938, 10490140.

## Final district sample locations

The 22 December boundary audit found alternative fully covered settlements for all 16 remaining catalog district groups. Both snapshot bundles now include these locations, using verified extracts dated 21 December 2026 at 02:51:20 IST. Five samples support preset rankings and three are verified empty preset samples. See the [final district audit and release rehearsal](PROGRESS.md#final-district-sample-coverage-and-local-release-rehearsal-on-22-december).

| Region | District | Settlement | Location ID | Extract |
| --- | --- | --- | ---: | --- |
| Assam | Karimganj | Chapra | 13156897 | north-eastern |
| Assam | South Salmara Mancachar | Hatsingimari | 11185376 | north-eastern |
| Bihar | Buxar | Dumraon | 1272225 | eastern |
| Chhattisgarh | Balrampur | Kusmi | 1265440 | central |
| Chhattisgarh | Sukma | Sukma | 1255531 | central |
| Delhi | East Delhi | Geeta Colony | 10265113 | northern |
| Delhi | North East Delhi | Shiamgir | 10263277 | northern |
| Delhi | Shahdara | Seelampur | 8593698 | northern |
| Delhi | South East | Tughlakabad | 1254129 | northern |
| Manipur | Tengnoupal | Sibong | 1256391 | north-eastern |
| Meghalaya | South Garo Hills | Rongra | 1258051 | north-eastern |
| Odisha | Nuapada | Kharhial | 1266924 | eastern |
| Sikkim | Pakyong | Rangli | 1258487 | north-eastern |
| Sikkim | Soreng | Soreng | 1255707 | north-eastern |
| Uttar Pradesh | Maharajganj | Maharaganj | 1264433 | central |
| West Bengal | Alipurduar | Alipur Duar | 1279003 | eastern |

## Independent district sample expansion

On 22 December, the diagnostic audit found independent catalog windows in all 410 district groups without a ranked sample. Boundary screening against the dated regional extracts allowed 409 distinct location windows. All were imported into the preset and custom-business bundles. The remaining South Salmara Mancachar candidate would require a different available extraction boundary or a different source. The second pass adds rankings in 34 district groups and records 100 new empty preset windows. The [latest progress audit](PROGRESS.md#evidence-gap-diagnosis-and-independent-district-sampling-on-22-december) lists results and category evidence gaps.

## 24 December nationwide renewal

All existing preset and custom-business windows were renewed with the six verified regional extracts dated 24 December 2026 at 02:51:27 IST. The seven-day cutoff is 31 December 2026 at 02:51:27 IST. See the [renewal audit](PROGRESS.md#nationwide-map-evidence-renewed-on-24-december) for changed ranking coverage.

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
