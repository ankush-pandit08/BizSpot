# BizSpot AI progress

## Nationwide map evidence renewed on 24 December

Refreshed all 1,246 preset and 1,247 custom-business windows with the six checksum-verified Geofabrik extracts dated 24 December 2026 at 02:51:27 IST. Each existing location was retained and each renewed window fits its source extraction boundary. The seven-day ranking cutoff for the renewed evidence is 31 December 2026 at 02:51:27 IST.

| Region | Preset windows | Custom windows | Previous ranked cells | Renewed ranked cells |
| --- | ---: | ---: | ---: | ---: |
| Central | 306 | 306 | 459 | 459 |
| Eastern | 201 | 201 | 362 | 362 |
| North-Eastern | 236 | 236 | 176 | 176 |
| Northern | 185 | 185 | 822 | 820 |
| Southern | 186 | 186 | 2390 | 2392 |
| Western | 132 | 133 | 1153 | 1154 |

The merged audit verified 761 directly sampled district groups and ranked results in 385 groups, compared with 385 before renewal. Gangavati gained two ranked pharmacy cells. Every previously ranked location and category pair retained at least one ranked cell. 150 preset windows have dated empty samples. The source date and scoring eligibility rules remain visible in the app.

The revised bundle passed 3,738 preset and 1,247 custom HTTP analysis checks. The rebuilt local API returned 36 Pune café ranks through the dashboard using the renewed snapshot. The VPS transfer archive uses explicit deployment files and a separate SHA-256 integrity record. VPS access and domain details are still needed to deploy publicly.

## Packaged HTTPS pilot verified on 24 December

Added a production Compose stack with a Caddy HTTPS edge, a standalone Next.js image, a FastAPI image with the bundled evidence, a persistent property database, and service health checks. Only Caddy publishes host ports. The API trusts forwarded client addresses only from the edge on its dedicated network. The [deployment guide](DEPLOYMENT.md) covers loopback rehearsal, public DNS and TLS configuration, provider settings and database recovery. CI now includes a packaged HTTPS smoke job.

Built and ran all three containers locally. The certificate-verified HTTPS snapshot preflight passed for Pune café, custom bakery, nearby analysis and the dated empty Kalimpong sample. Staff sign-in and sign-out passed with a secure host cookie, private cache headers and origin enforcement. Verified the forwarded address on the API logs, tested property database backup and restore in the packaged API, and confirmed that the web page, place search and MapLibre worker were served through the edge. Chromium rendered 36 ranked Pune café areas from the packaged snapshot API with simulated basemap tiles. Web lint, typing and formatting checks passed, along with 128 API tests and Ruff. The bundle used for this rehearsal had a ranking cutoff of 28 December 2026 at 02:51:20 IST.

The local pilot is packaged and verified. Public launch still needs an approved host and DNS name, production provider permissions, quotas and monitoring, deployment preflight, and a screen-reader walkthrough. Measuring real-world accuracy requires dated field observations. The [Thane and Turbhe field pairs](SCORING.md#thane-and-turbhe-field-review-pairs) are ready for visits. Commercial partner verification needs an authorized feed or sample records.

## Evidence gap diagnosis and independent district sampling on 22 December

Extended the district audit with mutually exclusive cell-level missing-evidence counts, category-level district gap summaries, and alternative candidate selection. The audit suggests an independent padded catalog window outside the existing samples in its district when available. The scoring gates and weights remain as documented. The pre-expansion audit reproduced all 837 existing preset window results.

The original 410 district groups without ranks each had an independent catalog candidate. Regional boundary checks confirmed 390 first-choice candidates and 19 other settlements. South Salmara Mancachar (Assam) has no additional independent window fully covered by the available extracts. Imported the other 409 windows into both snapshot bundles from the same checksum-verified extracts dated 21 December 2026 at 02:51:20 IST. The exact source cutoff remains 28 December 2026 at 02:51:20 IST.

| Extract | Independent windows | Newly ranked district groups | Added ranked cells | Empty windows |
| --- | ---: | ---: | ---: | ---: |
| Central | 123 | 8 | 25 | 23 |
| Eastern | 76 | 6 | 41 | 17 |
| North-Eastern | 102 | 5 | 23 | 54 |
| Northern | 52 | 6 | 21 | 2 |
| Southern | 28 | 7 | 22 | 3 |
| Western | 28 | 2 | 5 | 1 |
| **Total** | **409** | **34** | **137** | **100** |

The installed dataset contains 1,246 recent preset and 1,247 custom-business windows. All 761 labeled catalog district groups remain directly sampled. The audit reports 5,362 ranked preset cells across 385 district groups, leaving 376 without a reported ranking. The merged audit preserved every earlier result. The new category gap breakdown quantifies the sampled coverage:

| Evidence gap in labeled groups | Café | Pharmacy | Grocery |
| --- | ---: | ---: | ---: |
| Ranked sample | 188 | 255 | 322 |
| Recent samples are empty | 24 | 24 | 24 |
| Neither required signal observed in assessed cells | 219 | 20 | 146 |
| Missing mapped customer places | 42 | 1 | 17 |
| Missing mapped similar businesses | 188 | 440 | 187 |
| Signals found in separate cells | 100 | 21 | 65 |

All 128 API regression tests and Ruff checks passed. All 3,738 preset and 1,247 custom-business HTTP analyses matched the installed evidence (4,985 checks total). Six desktop and mobile Playwright tests verified keyboard place search, result focus and map photo selection. Playwright also verified Jorhat with five ranked café areas on desktop and Yat-kirana with a dated empty sample on mobile, using the snapshot API and simulated basemap tiles across street, satellite, terrain and evidence views. The regular live-first dashboard returned HTTP 200 and five ranked café areas for Jorhat. The [field review pairs for Thane and Turbhe](SCORING.md#thane-and-turbhe-field-review-pairs) provide six matched ranked and unranked comparisons across the three presets using the renewed dates and observed map counts. Physical visits and independently verified business records remain necessary for real-world accuracy measurements. Investigate remaining gaps using targeted additional evidence, preserve unranked results when the criteria are unmet, and renew all windows before the cutoff. The independent sample count measures map coverage; it does not establish field accuracy.

## Final district sample coverage and local release rehearsal on 22 December

Imported the 16 remaining district or division samples from four checksum-verified Geofabrik regional extracts. Each complete padded evidence window fits its published extract boundary. Both preset and custom-business snapshots retain the source timestamp of 21 December 2026 at 02:51:20 IST and the seven-day cutoff of 28 December 2026 at 02:51:20 IST.

| Extract | Added windows per bundle | Locations with preset rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Central | 3 | 0 | 0 |
| Eastern | 3 | 1 | 1 |
| Northern | 4 | 4 | 130 |
| North-Eastern | 6 | 0 | 0 |
| **Total** | **16** | **5** | **131** |

The merged audit preserves all 821 earlier preset results. It now reports 837 current preset windows, 838 custom-business windows, and 5,225 ranked preset cells across 351 of 761 catalog district or division groups. All 761 labeled groups have at least one direct preset sample. The other 410 groups have insufficient mapped evidence for rankings. The catalog supports 549,073 searchable places, including 2,719 records without a district label and 36 without a region label. District sample coverage measures the catalog groups and their local windows. Other settlements continue to use bounded live analysis and eligible stored evidence. Three new samples have no mapped preset observations.

Local release checks:

- All 127 API regression tests passed. Ruff lint and formatting checks passed for 53 files. All 2,511 preset and 838 custom HTTP analyses matched the installed evidence and audit (3,349 analyses total).
- Playwright verified desktop Tughlakabad (nine ranked café areas) and mobile Kusmi (zero ranked areas) using the installed snapshot API, with simulated basemap tiles across street, satellite, terrain and evidence appearances. Source attribution remained visible. The regular live-first dashboard returned HTTP 200 and independently reported nine ranked café areas for Tughlakabad using live evidence.
- The isolated loopback web and API preflight passed staff access, origin checks, cookies, Pune café, Pune custom bakery, nearby Pune café, and the dated empty Kalimpong sample.
- Twelve-sample local benchmarks returned full-journey p95 times of 3.52 seconds for Pune (concurrency three) and 74.01 milliseconds for Kalimpong (concurrency two). These measurements include local development-server overhead during processing.
- Backup and restore verified SQLite integrity using a temporary test database with a provisioned staff account. The production or private property store was never used for this rehearsal.

Remaining release work includes renewing the evidence before its cutoff, targeted investigation of the 410 unranked district groups, paired on-site map record and customer-anchor observations to measure real-world accuracy, an authorized property partner sample, assistive-technology testing, public-account scope, and an authorized HTTPS deployment with quotas, forwarding, alarms and preflight. Complete field measurements before presenting any accuracy percentage to judges.

## Southern Zone district coverage expansion on 22 December

Added 143 preset and custom-business windows from the checksum-verified Southern Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 133 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes ten smaller settlements in Andhra Pradesh, Karnataka, Kerala, Tamil Nadu and Telangana, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik Southern Zone extract](https://download.geofabrik.de/asia/india/southern-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Andaman and Nicobar | 3 | 1 | 7 |
| Andhra Pradesh | 26 | 22 | 318 |
| Karnataka | 30 | 23 | 195 |
| Kerala | 13 | 13 | 659 |
| Lakshadweep | 1 | 0 | 0 |
| Puducherry | 1 | 1 | 6 |
| Tamil Nadu | 36 | 26 | 258 |
| Telangana | 33 | 22 | 310 |

The merged audit preserves every earlier preset result. It reports 821 preset windows, 822 custom-business windows and 5,094 ranked preset cells across 346 district or division groups. Direct preset evidence now covers 745 of 761 labeled district or division groups. Of the additional windows, 108 support at least one preset ranking and three have no mapped preset observations. All 1,753 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 127 API tests passed. All 2,463 preset and 822 custom HTTP analyses matched the expanded audit. Playwright verified desktop Thiruvananthapuram with 25 ranked cafe areas and mobile Campbell Bay with a dated empty cafe sample across all four map appearances using simulated basemap tiles. The regular live-first dashboard independently returned 25 ranked cafe areas for Thiruvananthapuram.

The remaining 16 district groups now have alternative candidate settlements whose complete evidence windows fit the verified regional boundaries. Their imports are pending. Review the 399 sampled groups with insufficient evidence for rankings. Field validation, renewal before the cutoff and HTTPS release verification remain open.

## Eastern Zone district coverage expansion on 22 December

Added 92 preset and custom-business windows from the checksum-verified Eastern Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 84 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes eight smaller settlements in Bihar, Jharkhand, Odisha and West Bengal, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik Eastern Zone extract](https://download.geofabrik.de/asia/india/eastern-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Bihar | 32 | 12 | 31 |
| Jharkhand | 20 | 3 | 15 |
| Odisha | 23 | 5 | 13 |
| West Bengal | 17 | 8 | 94 |

The merged audit preserves every earlier preset result. It reports 678 preset windows, 679 custom-business windows and 3,341 ranked preset cells across 240 district or division groups. Direct preset evidence now covers 612 of 761 labeled district or division groups. Of the additional windows, 28 support at least one preset ranking and three have no mapped preset observations. All 153 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 127 API tests passed. All 2,034 preset and 679 custom HTTP analyses matched the expanded audit. Playwright verified desktop Siliguri with six ranked cafe areas and mobile Kalyansingapuram with a dated empty cafe sample across all four map appearances using simulated basemap tiles. The regular live-first dashboard independently returned six ranked cafe areas for Siliguri.

The remaining 149 unsampled district or division groups include 133 eligible Southern Zone groups. Review the evidence gaps in the 372 already sampled groups without rankings. Field visits, source renewal before the cutoff, and HTTPS staging remain open.

## North-Eastern Zone district coverage expansion on 22 December

Added 92 preset and custom-business windows from the checksum-verified North-Eastern Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 87 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes five smaller settlements in Assam, Manipur, Meghalaya and Tripura, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik North-Eastern Zone extract](https://download.geofabrik.de/asia/india/north-eastern-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Arunachal Pradesh | 17 | 1 | 2 |
| Assam | 28 | 7 | 22 |
| Manipur | 12 | 1 | 1 |
| Meghalaya | 10 | 2 | 7 |
| Mizoram | 5 | 1 | 1 |
| Nagaland | 10 | 0 | 0 |
| Sikkim | 4 | 2 | 6 |
| Tripura | 6 | 0 | 0 |

The merged audit preserves every earlier preset result. It reports 586 preset windows, 587 custom-business windows and 3,188 ranked preset cells across 212 district or division groups. Direct preset evidence now covers 528 of 761 labeled district or division groups. Of the additional windows, 14 support at least one preset ranking and 21 have no mapped preset observations. All 39 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 127 API tests passed. All 1,758 preset and 587 custom HTTP analyses matched the expanded audit. Playwright verified desktop Namchi with two ranked cafe areas and 320 px mobile Koloriang with a dated empty cafe sample across all four map appearances using simulated basemap tiles. The regular live-first dashboard independently returned two ranked cafe areas for Namchi.

The remaining 233 unsampled district or division groups are concentrated in the Southern and Eastern regions, with smaller gaps elsewhere. Review insufficient evidence in the 316 sampled groups with no rankings. Field visits, recurring renewal before the cutoff, and HTTPS release verification remain open.

## Northern Zone district coverage expansion on 21 December

Added 116 preset and custom-business windows from the checksum-verified Northern Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 108 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes eight smaller settlements in Haryana, Himachal Pradesh, Punjab and Rajasthan, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik Northern Zone extract](https://download.geofabrik.de/asia/india/northern-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Delhi | 6 | 6 | 175 |
| Haryana | 22 | 14 | 46 |
| Himachal Pradesh | 13 | 7 | 52 |
| Jammu and Kashmir | 19 | 3 | 7 |
| Ladakh | 1 | 1 | 1 |
| Punjab | 23 | 12 | 65 |
| Rajasthan | 32 | 14 | 75 |

The merged audit preserves every earlier preset result. It reports 494 preset windows, 495 custom-business windows and 3,149 ranked preset cells across 198 district or division groups. Direct preset coverage now includes 441 of 761 labeled district or division groups. Of the additional windows, 57 support at least one preset ranking. All 116 contain mapped preset observations. All 421 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 127 API tests passed. All 1,482 preset and 495 custom HTTP analyses matched the expanded audit. Playwright verified desktop Karol Bagh with 20 ranked cafe areas and mobile Chuari Khas with dated sparse evidence and zero rankings across all four map appearances using simulated basemap tiles. The live-first dashboard independently returned 20 ranked cafe areas for Karol Bagh.

Remaining work includes direct samples in 320 unsampled district or division groups and review of the evidence gaps in 243 already sampled groups that have no ranked areas. Prioritize the remaining Southern, Eastern and North-Eastern windows, renew dated sources before their ranking cutoff, and conduct independent field visits to validate mapped counts and scoring assumptions. Release tasks include HTTPS staging, recovery and monitoring rehearsals, performance and assistive-technology verification, deployment authorization and user authentication. Verified commercial property intake still needs a permitted partner sample.

## Central Zone district coverage expansion on 21 December

Added 144 preset and custom-business windows from the checksum-verified Central Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 136 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes eight smaller settlements in Chhattisgarh, Madhya Pradesh, Uttar Pradesh and Uttarakhand, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik Central Zone extract](https://download.geofabrik.de/asia/india/central-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Chhattisgarh | 25 | 2 | 3 |
| Madhya Pradesh | 42 | 6 | 25 |
| Uttar Pradesh | 67 | 23 | 124 |
| Uttarakhand | 10 | 3 | 32 |

The merged audit preserves every earlier preset result. It reports 378 preset windows, 379 custom-business windows and 2,728 ranked preset cells across 141 district or division groups. Of the additional windows, 34 support at least one preset ranking and 4 have no mapped preset observations. All 184 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 127 API tests passed. All 1,134 preset and 379 custom HTTP analyses matched the expanded audit. Playwright verified desktop Meerut with five ranked cafe areas and 320 px mobile Lad with a dated empty cafe sample across all four map appearances using simulated basemap tiles. The live-first dashboard returned five ranked cafe areas for Meerut.

Next, extend direct coverage in other unsampled district groups and collect independent field observations. The map-based rankings measure available mapped records. Field verification and HTTPS staging remain open.

## Thane and Navi Mumbai locality coverage on 21 December

GeoNames search lacked Turbhe, Sanpada, Rabale and several surrounding localities. Added a separately licensed set of 12 OpenStreetMap place nodes and municipal search aliases for seven existing GeoNames locations. The stable application IDs for supplementary records use the node ID plus 100,000,000,000. Qualified searches such as `Turbhe, Navi Mumbai` find the correct locality, and ambiguous Nerul results require a selection. [Turbhe map record](https://www.openstreetmap.org/node/7817299730)

Added direct preset and custom windows for Thane and 19 nearby localities using the verified Western Zone extract dated 21 December 2026 at 02:51:20 IST. Each has sufficient mapped evidence for at least one preset category. The audit preserves every previous preset result and adds 435 ranked cells, bringing the total to 2,544 across 107 ranked district or division groups. India search now covers 549,073 catalog locations, with 234 preset and 235 custom fallback windows.

| Location | Café areas | Pharmacy areas | Grocery areas |
| --- | ---: | ---: | ---: |
| Thane | 10 | 22 | 25 |
| Navi Mumbai | 5 | 9 | 15 |
| Vashi | 9 | 3 | 12 |
| Kopar Khairane | 5 | 3 | 6 |
| Airoli | 0 | 5 | 3 |
| Ghansoli | 4 | 5 | 5 |
| Kharghar | 3 | 5 | 5 |
| Belapurpada | 6 | 9 | 15 |
| Turbhe | 7 | 4 | 9 |
| Turbhe Village | 6 | 1 | 5 |
| Sanpada | 5 | 5 | 10 |
| Sanpada Village | 6 | 4 | 10 |
| Rabale Village | 1 | 3 | 7 |
| MIDC - Rabale | 0 | 2 | 4 |
| Juinagar | 3 | 8 | 12 |
| Digha | 5 | 10 | 8 |
| Nerul West | 7 | 8 | 15 |
| Nerul East | 5 | 7 | 15 |
| Seawoods East | 6 | 6 | 14 |
| Seawoods West | 5 | 11 | 12 |


All 127 API tests and 702 preset and 235 custom HTTP analysis checks passed. The production build, TypeScript, ESLint, Prettier and Ruff passed. Playwright used the renewed snapshot API and simulated basemap tiles to verify desktop Thane and mobile Turbhe in all four map appearances. A simulated device at Turbhe’s public map centre returned 10 ranked café areas within 3 km. The regular live-first dashboard independently returned 10 ranked café areas for Thane and seven for Turbhe. The real field agreement remains unmeasured.

The map evidence reaches its next seven-day cutoff on 28 December 2026 at 02:51:20 IST. Continue coverage audits for undersampled regions and collect dated field observations before treating the rank as a validated business recommendation.

## Western Zone district coverage expansion on 21 December

Added 76 preset and custom-business windows from the checksum-verified Western Zone extract dated 21 December 2026 at 02:51:20 IST. The district audit identified 68 previously unsampled GeoNames district or division groups whose largest catalog settlements have evidence windows fully inside the extract boundary. The batch also includes eight smaller settlements in Gujarat and Maharashtra, selected from the 1–5,000 and 5,001–25,000 catalog-population bands at least 12 km from the district sample. [Geofabrik Western Zone extract](https://download.geofabrik.de/asia/india/western-zone.html)

| Region | Added windows | Locations with rankings | Ranked cells added |
| --- | ---: | ---: | ---: |
| Dadra and Nagar Haveli and Daman and Diu | 3 | 1 | 2 |
| Goa | 2 | 2 | 54 |
| Gujarat | 34 | 13 | 51 |
| Maharashtra | 37 | 25 | 390 |

The merged audit preserves every earlier preset result. It reports 214 preset windows, 215 custom-business windows and 2,109 ranked preset cells across 107 district or division groups. Direct preset evidence now covers 197 catalog district or division groups. Of the additional windows, 41 support at least one preset ranking and one has no mapped preset observations. All 497 added ranked cells retain the documented evidence gates. The source date remains eligible until 28 December 2026 at 02:51:20 IST.

All 126 API tests passed. All 642 preset and 215 custom HTTP analyses matched the expanded audit. Playwright verified desktop Panjim with six ranked café areas and 320 px mobile Asara with a dated empty café sample across all four map appearances using simulated basemap tiles. The running live-first dashboard also returned six ranked café areas for Panjim.

Next, extend direct coverage in other unsampled district groups and collect independent field observations. The map-based rankings measure available mapped records. Field verification and HTTPS staging remain open.

## India map evidence renewal on 21 December

Renewed 138 preset and 139 custom-business windows using six publisher checksum-verified Geofabrik extracts. Their map dataset date is 21 December 2026 at 02:51:20 IST. The next seven-day ranking cutoff is 28 December 2026 at 02:51:20 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india/index.html)

| Region | Preset windows | Custom windows | Ranked preset cells |
| --- | ---: | ---: | ---: |
| Central | 36 | 36 | 250 |
| Eastern | 30 | 30 | 167 |
| North-Eastern | 36 | 36 | 114 |
| Northern | 13 | 13 | 250 |
| Southern | 15 | 15 | 615 |
| Western | 8 | 9 | 216 |

The expired bundle correctly gave zero ranked areas before renewal. The new audit supports 1,612 ranked preset cells in 67 district or division groups, compared with 1,612 while the previous dataset was still current. Compared with the previous fresh audit, all the same place and preset category combinations support rankings. The audit retains 15 verified empty preset windows and the original Kalyan and Ralegan Siddhi paths.

All 126 API tests passed. All 414 preset and 139 custom HTTP analyses matched the renewed audit. The local web-origin snapshot preflight passed ranked Pune café and bakery, nearby Pune, and verified-empty Kalimpong. Playwright verified desktop Pune and 320 px mobile Kalimpong across all four map appearances using simulated basemap tiles. The original field pair still has the same source record counts and ranking status. The restored live-first dashboard also returned 36 ranked café areas for Pune using live map evidence.

Continue regular renewal before the next cutoff. The Pune field visits and HTTPS staging verification remain pending.

## Link map records for field visits on 16 December

The On-Site Check panel now has a checklist for the current analysis with the area centre, dataset timestamp and source. It shows the exact map records counted as potential customer locations and similar businesses. A mapped zero and an unavailable count have distinct messages. The existing dated Pune field pair now links the individual records in its bundled map baseline.

Six desktop and mobile Playwright checks passed on the production build. They covered keyboard access, the 320 px layout, named and unnamed record links, a mapped zero, unavailable counts, and the existing save and report flow. The build, TypeScript, ESLint and Prettier passed. The refreshed dashboard is on its existing local address. The Pune field visits are pending, so the observed agreement with the map is still unmeasured.

## Preserve original field count criteria on 16 December

A custom business now has separate On-Site Checks for different customer location types or comparable-business tags at the same area. Changing the order of the selected types or tags keeps the same check. The form, saved check and report show the types used for the counts. The CSV includes the original types and custom tags so reviewers can group like-for-like observations. Older custom records with unrecorded customer criteria remain in Saved On-Site Checks and CSV exports.

Eight desktop and mobile Playwright checks passed against the production build. They covered custom profile changes and restored selections, preservation of older records, preset checks, the report, and CSV. The build, TypeScript, ESLint and Prettier passed. The refreshed local dashboard remains on port 3101 and the proxy returned Pune from the location API. The controlled browser observations do not supply field measurements.

The ranked and unranked Pune café field visits are still pending. No field agreement result has been measured. The next step is to collect those visits and compare counts and individual records using the saved source and criteria.

## Make On-Site Checks comparable on 15 December

On-Site Checks now record whether reported place counts cover all or part of the 600 metres around the selected point and save the area’s original ranked or unranked status. The saved check, printable report and CSV retain both raw counts. They calculate observed minus mapped only when both counts exist and the visit covered the full area. Older records keep their saved observations and show unrecorded coverage where applicable.

Six Playwright checks passed against the production build across desktop and mobile, including the 320 px layout. They exercised full, partial and unrecorded coverage, saved records, printing and CSV export using controlled observations. One desktop shortlist check timed out on the development server and passed in the production rerun. ESLint, Prettier, TypeScript and the production build passed. The local dashboard proxy returned Pune from the real location API.

The field guide includes two adjacent Pune café areas from the 14 December snapshot. B2 near Rangehills Corner ranked with four mapped customer locations and two similar businesses. B3 near Krushi Mahavidyalay was unranked with two mapped customer locations and zero similar businesses. These are the map baselines for the first field comparison. The next step is a dated visit to each area. Real-world agreement with the map remains unmeasured, and HTTPS staging verification remains open.

## Prefer current map evidence on 15 December

A live dataset older than seven days now triggers a check of the configured backup within the existing request budget. When neither live source is current, BizSpot checks cached evidence and local snapshots. A recent overlapping snapshot can replace an older exact snapshot, and only cells with a fully covered 600-metre neighbourhood can score. Cached evidence rechecks at the seven-day cutoff. A valid recent empty response keeps its original date and stops the live lookup. Older usable data retains its source and date and receives zero scores.

All 126 API tests passed, including five new regressions for older primary data, backup attribution, newly installed snapshots, and cutoff behaviour for named and device-radius searches. Ruff lint and format checks passed. Playwright exercised Discover and its report on desktop and mobile against an isolated API with controlled provider responses. The recent Pune café sample kept its 14 December dataset date and showed 36 ranked areas. The stale-only Kalimpong scenario preserved its test dataset date and showed zero ranked areas with an explanation. The checks simulated basemap tiles and did not contact the public providers.

Accuracy is BizSpot’s product priority. The next milestone is to collect dated On-Site Checks for ranked and unranked cells and compare the saved map counts with observed businesses and customer locations. These visits require local observers. HTTPS staging verification remains open, and the bundled evidence reaches its ranking cutoff on 21 December at 02:50:59 IST.

## Compare On-Site Checks with map counts on 14 December

Saved checks and printable reports now put mapped and observed customer locations and similar businesses side by side. The difference is calculated from the count saved with the original map date. Recorded zeros are shown as zeroes, and a dash marks missing counts or a difference that cannot be calculated.

Six desktop and mobile Playwright checks passed against the production build. They covered recorded zeroes, earlier checks without saved map counts, a newer map dataset, CSV export and printing. Playwright also checked the comparison layout at 1,280 px and 320 px using example observations. ESLint, Prettier, TypeScript and the production build passed. Field visits and HTTPS staging verification remain open.

## Snapshot release preflight on 14 December

Added `--snapshot-suite` to the pilot preflight. It checks ranked Pune café and bakery searches, a nearby Pune café search within 3 km, and Kalimpong's dated empty café sample through the web origin. Each case verifies snapshot evidence, the analysis reference, the cited answer and public listing search. Nearby results must preserve the requested centre and radius, and the empty result must report zero observations and zero scores.

All four scenarios passed through a local Next.js proxy and snapshot-mode API using the renewed Geofabrik bundle. The existing Kalimpong single-location preflight also passed. All 121 API tests and Ruff checks passed. HTTPS staging verification and field checks remain open.

## India map evidence renewal on 14 December

Renewed 138 preset and 139 custom-business windows from six checksum-verified Geofabrik extracts. The files record map data through 14 December 2026 at 02:50:59 IST. The seven-day ranking cutoff is 21 December 2026 at 02:50:59 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india/index.html)

| Extract | Preset windows | Custom windows | Ranked preset cells before / after |
| --- | ---: | ---: | ---: |
| Central | 36 | 36 | 249 / 250 |
| Eastern | 30 | 30 | 167 / 167 |
| North-Eastern | 36 | 36 | 114 / 114 |
| Northern | 13 | 13 | 250 / 250 |
| Southern | 15 | 15 | 615 / 615 |
| Western | 8 | 9 | 216 / 216 |

The audit found 1,612 ranked preset cells across 67 district or division groups, compared with 1,611 ranked cells before renewal. Every place and preset category that previously had ranked areas still has them. The 15 verified empty preset windows still show a dataset date and zero ranked areas. The bundle keeps the Kalyan pilot path and Ralegan Siddhi's custom-only window.

All 115 API tests and Ruff checks passed. The same running snapshot-mode API picked up the newer dataset date. All 414 preset HTTP analyses matched the audit, and all 139 custom bakery analyses used the renewed source. The Bhopal grocery search rose from three to four ranked areas, and the Pune bakery sample rose from 27 to 28. Nearby Pune ranked 29 café areas. Playwright checked all four map appearances for ranked Pune on desktop and dated unranked Kalimpong at 320 px with simulated basemap tiles.

Continue source renewal before the next cutoff. Field validation and HTTPS staging verification remain open.

## Dresel Asia backup configured on 11 December

The local pilot uses Dresel Asia Overpass as its free backup. The operator permits low-volume commercial use without a key. BizSpot keeps the backup endpoint and original OpenStreetMap dataset date in the result. The repository includes the pilot URL in the configuration example and documents the provider’s terms and query logging. [Dresel Asia](https://ovp.dresel.systems/en/) · [Provider FAQ](https://ovp.dresel.systems/en/faq.html)

Playwright verified the dashboard at 1,280 px and 320 px after forcing the primary to return HTTP 503. Desktop received the real backup response and mobile reused it from cache. Both showed 12 mapped gyms and 10 ranked areas using 342 OpenStreetMap records dated 10 December 2026 at 02:50:55 IST. The source link and dataset date persisted in Discover and the report, and switching all four map appearances preserved the competitor view. The browser test simulated basemap tiles. Browser plugin unavailable. The restored local preview also returned the same ranked result from Dresel through the normal dashboard proxy after a real primary failure. All 115 API tests and Ruff checks passed.

The local dashboard is ready to check at `http://127.0.0.1:3031/discover`. HTTPS staging and field checks remain open. Verify that staging traffic fits the provider’s fair-use policy and renew the bundled data before the 17 December ranking cutoff.

## Backup map provider on 10 December

The default Overpass endpoint returned an HTML database error for a bounded Pune query. BizSpot now supports an optional backup via `BIZSPOT_OVERPASS_FALLBACK_URL`. A failed primary request can use the backup within the existing 23-second live-query budget. Successful and verified empty results retain the provider and date that returned them. When live lookups fail, the API uses available dated snapshots or leaves the grid unranked.

All 115 API tests and Ruff checks passed. The new cases cover HTML and HTTP failures, incomplete replies, primary timeouts, a valid empty result, and snapshot fallback. Playwright Chromium checked that the backup source and dataset date were visible on desktop and mobile, including clickable map evidence across all four appearances. It also verified that a search with no usable source showed zero ranked areas and the unavailable message. Browser plugin unavailable. The browser tests used controlled map-provider and basemap responses.

Configure an approved backup and run ranked, sparse and outage checks on the HTTPS staging origin. Renew the bundled data before the 17 December ranking cutoff. Field observations and manual screen-reader verification remain open.

## Live map evidence for custom businesses on 10 December

Custom Overpass responses now keep the approved competitor keys from the selected idea and the keys used for customer locations and transit. The API can use records for gyms, tailors, guest houses, and healthcare businesses that the response filter previously dropped. The same fix lets a `healthcare` record supply customer evidence for a business such as an optician. Preset snapshot capture keeps its existing tag selection.

All 107 API tests and Ruff checks passed. Five regression cases exercised the HTTP response parser for named and nearby searches and verified that mapped competitors and customer locations reached the scorer. A preset capture test checked the saved tags. Playwright Chromium checked a gym in Pune at 1,280 px and a tailor in Kochi at 320 px. Both flows used plan autofill and displayed ranked areas, customer locations and a clickable competitor marker in all four map appearances. The report displayed the original dataset date. Browser plugin unavailable. The test simulated basemap tiles.

The public Pune query received an HTML error page through the configured provider from this environment. The browser rehearsal used controlled provider responses. Recheck the public connection on HTTPS staging with a custom business and keep the bundled sources current before the 17 December ranking cutoff. Field observations and manual screen-reader checks remain open.

## Shared map evidence for named places on 10 December

Named-place searches now reuse one overlapping map snapshot when the live provider and a snapshot for the selected place are unavailable. The API preserves the selected place and original source date, and filters map records to the part of the search the snapshot covers. Each area needs a fully covered 600-metre neighbourhood to report counts or receive a score. The dashboard and printable report explain partial coverage for a named place or device radius.

With the bundled 10 December data, Shivaji Nagar in Pune returned 38 ranked café areas and left nine cells without full coverage unscored. Kurla in Mumbai returned 20 ranked café areas and had full coverage for all of its cells. Both places previously returned unavailable in snapshot mode. The audit of 138 directly bundled places reproduced all 1,611 existing preset rankings.

All 101 API tests and Ruff checks passed. The new tests cover preset and custom snapshot reuse, clipped observations, additions and preference for a dedicated snapshot. Eight desktop and mobile Playwright regressions passed serially against the production build after the parallel attempt timed out. A separate live dashboard check verified reused map evidence in Shivaji Nagar at 1,280 px and Kurla at 320 px. It verified the four map appearances, selected-area details, source date and printable report. The browser checks simulated basemap tiles. The Shivaji Nagar benchmark completed analysis, evidence Q&A and property search for both samples. ESLint, Prettier, TypeScript and the production build passed.

Continue independent On-Site Checks for ranked and sparse areas, then compare the observed businesses and customer locations with the saved map counts. Renew the extracts before the 17 December ranking cutoff. Manual screen-reader testing and HTTPS staging verification remain open.

## North-Eastern small-place coverage on 10 December

Added preset and custom-business snapshots for 13 places in previously unsampled GeoNames district or division groups across seven North-Eastern states. The samples cover six places with catalog populations of 1–5,000 and seven towns with catalog populations of 5,001–25,000. Each window passed the source checksum and boundary checks. The extract records map data through 10 December 2026 at 02:50:55 IST. Its ranking cutoff is 17 December 2026 at 02:50:55 IST. [Geofabrik North-Eastern Zone extract](https://download.geofabrik.de/asia/india/north-eastern-zone.html)

| State | Place | District or division group | Mapped preset records | Ranked pharmacy areas |
| --- | --- | --- | ---: | ---: |
| Arunachal Pradesh | Anini | Dibāng Valley | 3 | 0 |
| Arunachal Pradesh | Boleng | Siang | 2 | 0 |
| Assam | Damara Patpara | Goālpāra | 0 | 0 |
| Assam | Salakati | Kokrajhar | 2 | 0 |
| Mizoram | Khawhai | Khawzawl | 1 | 0 |
| Mizoram | North Vanlaiphai | Serchhip | 0 | 0 |
| Arunachal Pradesh | Jining | West Siang | 0 | 0 |
| Assam | Mariani | Jorhat | 5 | 0 |
| Manipur | Mayang Imphal | Imphal West | 1 | 0 |
| Meghalaya | Williamnagar | East Gāro Hills | 2 | 0 |
| Mizoram | Kolasib | Kolasib district | 2 | 0 |
| Nagaland | Kiphire | Kiphire | 2 | 0 |
| Tripura | Kailashahar | Unakoti | 11 | 2 |

Kailashahar, Tripura, had enough mapped customer and competitor evidence for two pharmacy areas. All other preset results have zero ranked areas. Damara Patpara, Jining and North Vanlaiphai have dated, verified empty preset samples. The national audit now covers 138 preset and 139 custom windows, with 129 district or division groups sampled and 67 with at least one ranked result. The total rose from 1,609 to 1,611 ranked preset areas and from 12 to 15 verified empty preset windows. Every prior preset result matched the baseline.

All 99 API tests and Ruff checks passed. The running dashboard proxy returned the new source date for all 52 analyses, covering the three presets and a custom bakery search for each place. The running API picked up the snapshots as soon as they were installed. Local release preflights passed for ranked Pune and unranked Damara Patpara. Playwright Chromium checked Kailashahar at 1,280 px and Damara Patpara at 320 px through the actual dashboard and API. Both showed the source date and expected result count while switching all four map appearances. The empty result also appeared in the printable report. Browser plugin unavailable. Basemap tile responses were simulated in these checks.

Collect On-Site Checks in samples like Kailashahar and Mariani to compare mapped competitors and customer locations with what people find in the field. Renew both bundles before the 17 December cutoff. Manual screen-reader testing and HTTPS staging verification remain open.

## Clearer explanations for unranked searches · 10 December 2026

Discover and the printable report now show why a search received zero scores. The API distinguishes stale map evidence, a nearby search with no fully covered cell, a verified empty sample, and insufficient observations. A provider outage keeps its own message. The same seven-day cutoff and evidence requirements determine which areas rank.

All 99 API tests and 12 targeted desktop and mobile Playwright tests passed. The API rehearsal confirmed the four ranking limits and the ranked and unavailable states. Lint, formatting, type checks and the production build passed. After restarting the local API, the live dashboard returned 36 ranked café areas for Pune and displayed Kalimpong’s dated empty sample at 320 px. Both local release checks passed.

Manual screen-reader testing, actual field observations and HTTPS staging verification remain open.

## Field review CSV export · 10 December 2026

**Saved On-Site Checks** now downloads the checks saved in the current browser as a UTF-8 CSV. Each row includes the visit time in IST, the original map date and counts, and the observations recorded during the visit. Missing values remain blank, and recorded zeros are preserved. Formula-like text receives a visible text prefix in the export. [OWASP guidance on spreadsheet formulas in CSV](https://community.owasp.org/attacks/CSV_Injection)

All 10 targeted desktop and mobile Playwright tests passed. The download test verified the file contents for older records, mapped and observed zeros, local-language text, commas, quotes and multiline notes. The running dashboard exported a simulated check against the real Pune snapshot at 320 px. Lint, formatting, type checks and the production build passed.

Collect actual checks for a sample of ranked and unranked areas, then compare observations against the saved map counts. HTTPS staging and manual screen-reader verification remain open.

## Saved map evidence for On-Site Checks · 10 December 2026

Saved checks now keep the map dataset date and the area’s mapped customer locations and similar-business counts. Editing a visit preserves that evidence after a map refresh. The printable report shows the saved comparison alongside the current analysis. **Start a new check** opens a blank visit and uses the current map evidence when saved. Older checks retain their observations and saved dates.

All 10 targeted desktop and mobile Playwright tests passed. They covered saved-check history, editing after a map refresh, replacing a check, older saved records, and print layout. A synthetic visit using the live local Pune snapshot verified saving, cancelling a new check and printing at 320 px. Lint, formatting, type checks and the production build passed.

Field validation with actual visits, manual screen-reader checks and HTTPS staging verification remain open.

## Automatic snapshot cache refresh · 10 December 2026

New preset, custom-business and nearby searches detect changes to installed snapshot files, including additions to previously empty searches. Cached offline results are refreshed from disk during the live-query retry cooldown. Existing analysis references keep the original evidence date so their follow-up answers stay tied to the loaded result.

Five regressions cover preset and custom replacements, nearby file additions and removals, Kalyan fallback changes, and updates during an in-flight retry. All 99 API tests and Ruff checks passed. A same-process rehearsal through the normal analysis endpoint loaded the 9 December Pune files, then picked up the 10 December date after replacement for the named café search, nearby café search and named bakery search.

Restarted the local API with its existing staff database and snapshot settings. Playwright verified Pune on desktop and a simulated Pune device-location search at 320 px through the running dashboard, including all four map appearances. The normal proxy also returned the current snapshot for a custom bakery, and both local release checks passed.

The next scheduled data cutoff remains 17 December 2026 at 02:50:55 IST. Manual screen-reader and HTTPS staging checks remain open.

## India map evidence renewal on 10 December

Renewed 125 preset and 126 custom-business windows from six checksum-verified Geofabrik extracts. The files record map data through 10 December 2026 at 02:50:55 IST. The seven-day ranking cutoff is 17 December 2026 at 02:50:55 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india.html)

| Extract | Preset windows | Custom windows | Ranked preset cells before / after |
| --- | ---: | ---: | ---: |
| Central | 36 | 36 | 249 / 249 |
| Eastern | 30 | 30 | 167 / 167 |
| North-Eastern | 23 | 23 | 112 / 112 |
| Northern | 13 | 13 | 250 / 250 |
| Southern | 15 | 15 | 615 / 615 |
| Western | 8 | 9 | 216 / 216 |

The audit found 1,609 ranked preset cells across 66 district or division groups, compared with 1,609 ranked cells before renewal. Every place and preset category that previously had ranked areas still has them. The 12 verified empty preset windows still show a dataset date and zero ranked areas. The bundle keeps the Kalyan pilot path and Ralegan Siddhi's custom-only window.

All 94 API tests and Ruff checks passed. All 375 preset HTTP analyses matched the updated audit, and all 126 custom bakery analyses loaded the matching source date. Nearby Pune ranked 29 areas. Playwright checked all four map appearances for ranked Pune on desktop and dated unranked Kalimpong at 320 px. The normal dashboard proxy served the renewed date for both places after eviction of the earlier in-memory results. Both local release checks passed.

Continue source renewal before the next cutoff. Field validation and HTTPS staging verification remain open.

## Renewal from the coverage audit · 9 December 2026

Compared the latest publisher checksum with the previously verified extract for each of the six India zones. All six match the files used in the installed bundles, so the evidence still reflects 9 December 2026 at 02:51:32 IST. The next ranking cutoff remains 16 December 2026 at 02:51:32 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india.html)

Added `refresh_region --renew-from-audit` to stage the same preset and custom windows for one source, including custom-only and verified empty windows. Renewal checks the checksum and boundary, then rejects an extract whose dataset date does not advance the most recent matching batch.

All 94 API tests and Ruff checks passed. A verified synthetic extract exercised successful renewal and both membership lists. The actual Western Zone archive was rejected at the timestamp check and produced no candidate. The next step is to stage and compare both bundles when newer verified regional extracts are available.

## Custom-business evidence refresh audit · 9 December 2026

The India coverage audit now reports a separate `custom_refresh_plan`. It uses the same file-size limit, snapshot fingerprint and source-date rules as the API. A plan includes validated empty samples and custom-only places, and lists unreadable files and unknown GeoNames IDs separately. The operator can check a candidate bundle with `--custom-snapshot-dir`.

All 93 API tests passed, along with Ruff lint and formatting. The national run matched the previous preset report across all 125 preset windows. The new plan validated 126 custom windows in six batches, including Ralegan Siddhi, with no unavailable or unknown IDs. All six fall within a seven-day lookahead and share a cutoff of 16 December 2026 at 02:51:32 IST. The first published commit also passed both GitHub Actions jobs. [First GitHub Actions run](https://github.com/ankush-pandit08/BizSpot/actions/runs/48295484438)

Renew both bundles from verified extracts before the cutoff. Continue manual screen-reader and field validation and run the preflight on the authorized HTTPS staging origin.

## Discover map framing · 9 December 2026

Discover keeps the full search extent in view when it highlights the top-ranked area. Selecting an area already on screen keeps the camera in place. Selecting an off-screen area in a named-place search pans to it. **Show search area** restores the search extent after panning or zooming and keeps the current map appearance, evidence view and selected area.

The new camera regression reproduced the old centering shift and checks the overview, visible and off-screen selections, and keyboard activation of the reset. A browser rehearsal using the bundled Pune café snapshot displayed the whole grid and restored the overview at 1,280 px and 320 px. All 14 targeted desktop and mobile Playwright tests passed, covering map framing, all four appearances, map and list selection, photo picking, nearby search and keyboard navigation. Lint, formatting, type checks and the production build passed.

The remaining release checks include manual screen-reader and field validation, plus the preflight on the authorized HTTPS staging origin.

## Ranked and unranked release verification · 9 December 2026

The pilot preflight and performance benchmark now require a valid map dataset timestamp with a timezone. They share the provider’s five-minute clock tolerance and reject ranked results beyond the scorer’s seven-day freshness limit. They also reject invalid map scores. Older dated evidence can pass the limited-result check when the grid has no scores. The preflight’s optional `--expect limited` checks that case through the same web and API routes as the normal ranked check.

All 92 API tests passed, and Ruff lint and formatting passed. Through the local web origin, the default preflight passed for ranked Pune cafés, and `--expect limited` passed for the dated unranked Kalimpong café sample. A two-sample Pune benchmark passed. A deliberately incorrect limited expectation for Pune exited with code 1 and a ranking mismatch diagnostic.

Repeat the ranked and dated unranked checks on the authorized HTTPS staging origin. Manual screen-reader and field validation checks remain open.

## Place search accessibility and release checks · 9 December 2026

Discover keeps a single announcement region mounted throughout place search. It reports loading, the number of matches, and guidance when there are none. Keyboard selection and Escape keep focus on the search input. The regression failed on the original picker and passed with the announcement region in place.

All 14 targeted desktop and mobile Playwright checks passed, covering type-ahead search, manual selection, ambiguous names, device location and analysis retry. Automated axe scans found no WCAG violations in 12 checks across the landing page, staff sign-in, empty dashboard, place suggestions, ranked evidence and photo dialog at 1,280 px and 320 px. Lint, formatting, type checks and the production build passed.

The local release preflight passed for the web routes, staff origin and cookie settings, dated analysis, cited answer and public listing search. Added a manual screen-reader checklist to the README. The next release checks are to confirm speech and focus with a screen reader and run the preflight against the authorized HTTPS staging URL.

## Discover usability fixes · 9 December 2026

- Put autofill, device-location and analysis feedback beside the action that triggered it. The analysis button keeps keyboard focus during loading and can be used again after a service error.
- Moved appearance, view and photo controls below the map on narrow screens. The 320 px check reduced control overlap from 25% of the map to zero. Starting a photo pin brings the map into view, and Escape returns focus to its picker.
- Show the first six available unranked areas when the sample contains mapped places but is too sparse for ranking. Each area opens its evidence details. Verified empty samples and service outages retain their own messages.

All 44 desktop and mobile Playwright tests passed against a local production build. They covered all four map appearances, the photo viewer, Discover, staff review and partner imports. A separate production check used the bundled Pune evidence at 1,280 px and 320 px and verified retry feedback, the photo picker and the absence of horizontal overflow on the landing, Discover and staff pages. All 84 API tests passed. Frontend lint, formatting, type checks and the production build passed.

Next, complete the manual screen-reader pass and run the release preflight on the authorized HTTPS staging origin. Keep the next bundled map refresh ahead of the 16 December evidence cutoff.

## India map evidence renewal on 9 December

Renewed 125 preset and 126 custom-business windows from six checksum-verified Geofabrik extracts. The files record map data through 9 December 2026 at 02:51:32 IST. The seven-day ranking cutoff is 16 December 2026 at 02:51:32 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india.html)

| Extract | Preset windows | Custom windows | Ranked preset cells before / after |
| --- | ---: | ---: | ---: |
| Central | 36 | 36 | 249 / 249 |
| Eastern | 30 | 30 | 167 / 167 |
| North-Eastern | 23 | 23 | 112 / 112 |
| Northern | 13 | 13 | 250 / 250 |
| Southern | 15 | 15 | 615 / 615 |
| Western | 8 | 9 | 216 / 216 |

The audit found 1,609 ranked preset cells across 66 district or division groups, compared with 1,609 ranked cells before renewal. Every place and preset category that previously had ranked areas still has them. The 12 verified empty preset windows still show a dataset date and zero ranked areas. The bundle keeps the Kalyan pilot path and Ralegan Siddhi's custom-only window.

All 84 API tests and Ruff checks passed. All 375 preset HTTP analyses matched the coverage audit, and all 126 custom bakery analyses loaded the renewed source. Nearby Pune returned 29 ranked areas. Playwright confirmed Pune's 36 ranked café areas on desktop and Kalimpong's dated zero-area result at 320 px, checking all four map appearances for each.

Continue source renewal before the next cutoff. Field validation and HTTPS staging verification remain open.

## Street-photo keyboard access · 9 December 2026

Discover can now select an arbitrary photo spot with a keyboard. **Pick a photo spot** focuses the map and marks the center with a crosshair. Arrow keys pan the map, and Enter or **Use map center** opens photos at that spot. Escape cancels and returns focus to the picker. Pointer selection still works.

Also recorded the previously verified gallery and report work. The native photo dialog exposes its name and location, keeps focus at photo and zoom limits, and returns it to the opening control. Zoomed photos support keyboard panning. Desktop and mobile report checks exercised the named main region, print controls and return focus.

Eight current desktop and mobile Playwright checks passed, covering point selection, cancellation, the photo viewer, map appearances and the results shortcut. A local Pune snapshot check verified the crosshair and keyboard flow at 1,280 px and 320 px with photo responses simulated. Lint, formatting, type checks and the production build passed. Browser verification used Playwright Chromium because the Browser plugin skill was unavailable.

Manual screen-reader speech and HTTPS staging checks remain pending. Check for newer verified India map extracts before the current bundled evidence reaches its 14 December ranking cutoff.

## Discover keyboard accessibility · 8 December 2026

Kept focus on the analysis button while a request is running and blocked repeat submissions from that control. Added **Go to area results** to reach the results heading without tabbing through the map. The results status stays mounted for announcements. The map has a visible keyboard focus outline, and filters, map and results keep the same order on narrow screens.

All 14 targeted desktop and mobile Playwright checks passed. They covered the keyboard shortcut, location and nearby search, map appearances, shortlist actions, unavailable evidence and cited questions. A real Pune snapshot browser rehearsal passed at 1,280 px and 320 px. Frontend lint, formatting, type checks and the production build passed. Browser verification used the repository's Playwright Chromium setup because the Browser plugin skill was unavailable.

The next release check is a manual assistive-technology pass and deployment verification once an HTTPS staging origin is available.

## Pilot performance benchmark · 8 December 2026

Added a bounded benchmark for analysis, cited questions and public property search through the web origin. The benchmark checks the requested place and category, expected ranking state, and evidence date across the journey. The release preflight uses the same checks. Operators can set a p95 latency target that fails the command when exceeded.

Measured against local production Next.js and two Uvicorn workers using bundled snapshots dated 7 December 2026 at 02:51 IST. Each case used one warm-up followed by 12 measured journeys with three concurrent journeys.

| Café analysis | Median journey | p95 journey | Largest decoded analysis |
| --- | ---: | ---: | ---: |
| Pune, ranked | 299 ms | 432 ms | 285,369 bytes |
| Kalimpong, dated and unranked | 81 ms | 96 ms | 85,962 bytes |

All 84 API tests, Ruff lint and formatting, and the Next.js production build passed. The local preflight passed. An intentionally low p95 target returned exit code 1. These measurements cover the API through the web proxy using bundled evidence.

Next, repeat the preflight and benchmark on the approved HTTPS staging deployment, verify trusted forwarding and alert delivery, and record performance with the deployment's data settings. A real partner pilot still requires authorized listing data and verified rent and availability.

## Shared analysis references · 8 December 2026

Added an opt-in SQLite cache for API workers on the same machine. Questions, property searches and submissions can reuse the analysis issued by another worker. References expire after 30 minutes or at the map evidence freshness cutoff for ranked results. The shared cache holds up to 128 results and removes expired entries while the service is running. The normal single-worker setup keeps references in memory.

All 77 API tests and the full Ruff lint and formatting checks passed. The two-process rehearsal reused named and nearby Pune analyses, compared evidence dates and submitted a synthetic property through the second process. Chromium verified Discover’s dated question answer and property-panel loading through the second process at 1,280 px and 320 px.

The deployment still needs a private cache path and a preflight run on its intended worker configuration. The next release checks are deployment proxy forwarding, alert delivery and pilot performance. Real partner publication still requires an authorized dated sample and direct confirmation of rent and availability.

## Pilot rate-limit monitoring · 8 December 2026

Added structured API warning events for throttled staff sign-ins and public property submissions. Each event records the operation, scope, UTC timestamp and retry delay. A separate scope identifies busy password-check slots. The event fields omit client addresses, credentials, account names, analysis IDs and payloads.

All 73 API tests and the full Ruff lint and formatting checks passed. A local Uvicorn rehearsal sent synthetic requests to both operations and confirmed that each HTTP 429 had a matching event and retry delay. The README explains log collection, grouping by scope and a staging check.

Verify alert delivery and trusted forwarding on the chosen deployment. The next local release task is sharing analysis references across API workers. The live pilot still needs an HTTPS deployment, an authorized partner batch and direct confirmation of rent and availability.

## Commercial property backup and recovery · 8 December 2026

Added an operator command that backs up the SQLite property store while the API is running and restores a checked copy to a new path. The copy preserves listings, reviews, partner provenance and staff accounts. It clears browser sessions so a restore requires a new sign-in. The command rejects existing destinations, unrelated databases and broken foreign keys.

All 72 API tests and the full Ruff lint and formatting checks passed. The recovery test confirmed that committed WAL records were retained while an open, uncommitted edit was excluded. A local CLI and Chromium rehearsal backed up and restored synthetic units. The restored API rejected the old session and showed the pending queue, verified review history and public listing after a fresh sign-in.

The next locally actionable release task is rate-limit monitoring. The live pilot still needs an HTTPS deployment, an authorized partner batch and field confirmation of asking rent and availability.

## Commercial listing pilot deployment check · 8 December 2026

Added an operator preflight for the BizSpot web origin. It checks that staff pages are reachable, that anonymous users cannot open the private queue or source list, and that staff routes enforce origin, cookie and no-store settings. It runs a dated benchmark and uses the same analysis reference for a cited answer and the public property search. The command defaults to HTTPS and supports a loopback-only rehearsal.

All 69 API tests, Ruff lint and formatting, and eight targeted desktop and mobile Playwright checks passed. The preflight passed through local Next.js and FastAPI with a synthetic reviewer and a dated Pune snapshot. The partner withdrawal regression confirms that independent property submissions can reuse an address after its feed is disabled.

The live pilot needs a deployment URL, an authorized partner’s dated sample and actual rent and availability confirmations. Run the preflight against that HTTPS origin and verify forwarding, recovery and monitoring before publishing the sample.

## Authorized commercial listing intake · 7 December 2026

Staff can import small JSON batches from an operator-registered partner. Newer records return to pending review and supersede the previous version. Replays, stale records and conflicts receive separate outcomes. Disabling a source withdraws its active records and frees addresses for independent submissions.

Partner verification records the date and method used to confirm asking rent and availability. Discover shows the partner report date and field-check date separately. Publication requires a fresh review and field check. Commercial property records remain separate from area scoring.

All 63 API tests and eight targeted desktop and mobile Playwright checks passed. The Next.js production build, TypeScript, ESLint, Prettier and Ruff checks for the changed Python files passed. A Chromium smoke test with the real local API and an isolated synthetic Pune batch verified pending privacy, staff approval and public attribution in Discover at 320 px.

The next milestone is a live pilot with one partner that grants written publication permission and supplies a dated sample. Complete deployment checks and record direct rent and availability confirmations before publishing real units.

## Staff moderation and property submission limits

Added **Staff property review** with named operator accounts, sign-in, and a private moderation queue. Staff can inspect submitted evidence, verify or reject pending units, and withdraw verified units. Review history records the signed-in reviewer. The existing local operator CLI still works, and the browser rejects stale decisions with HTTP 409.

Passwords are hashed with scrypt. Eight-hour HttpOnly sessions use digest storage and can be revoked by sign-out, password rotation, or disabling the account. Staff mutations check the configured browser origin. Shared SQLite counters limit public submissions and staff sign-in attempts. Public analysis and reviewed property listings remain available without staff access.

All 58 API tests, Ruff checks, frontend lint, formatting, type checks, and the production build passed. Eight desktop and mobile Playwright regressions passed. A real browser smoke test verified sign-in, private evidence, review attribution, withdrawal, and session revocation on desktop and at 320 px. The normal local preview returned HTTP 401 with `Cache-Control: no-store` for an anonymous queue request.

The normal preview has no staff accounts yet. A trusted local operator can create the first account with the masked staff CLI. Deployment still needs HTTPS, trusted proxy configuration, and production abuse monitoring. The next milestone is a verified pilot with an authorized listing source and field checks of asking rents and availability.

## Moderated commercial property submissions

Discover now has a **Commercial properties** panel and a submission form scoped to the current search. Owners and authorized brokers can submit a unit address, PIN code, coordinates, asking rent, size, availability and evidence link. Deposit, photo link and a consented business contact are optional. Pending or rejected submissions and private verification notes never appear in public results.

The local SQLite store retains submissions and review history. The trusted operator CLI can inspect, verify, reject, and withdraw a unit. A partial unique index prevents concurrent duplicate submissions for the same normalized active unit address and PIN code. Public results show available properties reviewed in the past 30 days within the selected search boundary or device radius. Listing evidence and asking rent remain separate from area ranks.

All 53 API tests, Ruff checks, frontend lint, formatting, type checks, and the production build passed. Ten desktop and mobile Playwright regressions passed. Both property browser tests passed again with the final accessibility regression assertion. The isolated live smoke test covered submission, approval with dated evidence, and withdrawal on desktop and at 320 px mobile. The normal Discover proxy returned an empty public list and correctly rejected an expired analysis reference.

No authorized listing feed is connected. Actual properties require operator review. The next release milestone is authenticated staff moderation and abuse controls for public submissions, followed by a pilot with an authorized listing source.

## Evidence-grounded questions in Discover

Added **Ask about this analysis** below the map. Users can review why an area scored, compare two grid areas, find areas with fewer mapped competitors, and check which facts need a visit. Answers carry the dataset date and link to supporting OpenStreetMap records. A question about a different named place prompts a separate analysis. Dated empty data and missing map evidence have separate responses.

The question endpoint uses an opaque reference to the exact returned analysis. The API holds at most 32 references per process, valid for up to 30 minutes. Ranked references also respect the existing source-age cutoff. Suggested questions and common phrasings use local routing. Groq classifies other typed questions. BizSpot derives scores, counts, text, and citations from the loaded map result.

All 50 API tests, Ruff, ESLint, Prettier, TypeScript, and the production build passed. Ten desktop and mobile Playwright regressions passed. End-to-end checks compared real Pune cells with dated citations and showed Kalimpong's verified empty sample at 320 px. The local API proxy returned a dated Pune answer. The configured Groq integration interpreted a synthetic Hindi question and returned a grounded answer.

Production authentication, deployment quotas, and cross-worker analysis references remain open. Field confirmation is still required for actual foot traffic, operating status, rent, and property availability. Next product milestone is verified property submissions with source evidence and review. Continue renewing map snapshots before the ranking cutoff.

## December renewal of bundled map evidence

Renewed all 125 preset windows and 126 custom-business windows from six checksum-verified regional extracts. The extract replication timestamp is 7 December 2026 at 02:51:20 IST. These datasets reach the seven-day ranking cutoff on 14 December 2026 at 02:51:20 IST. [Geofabrik India extracts](https://download.geofabrik.de/asia/india.html)

| Extract | Preset windows | Custom windows | Ranked preset cells before / after |
| --- | ---: | ---: | ---: |
| Central | 36 | 36 | 249 / 249 |
| Eastern | 30 | 30 | 167 / 167 |
| North-Eastern | 23 | 23 | 112 / 112 |
| Northern | 13 | 13 | 250 / 250 |
| Southern | 15 | 15 | 615 / 615 |
| Western | 8 | 9 | 215 / 216 |

The nationwide catalog audit has ranked samples in 66 named district or division groups (previously 66). Ranked preset cells total 1,609, previously 1,608. Every preset place and category that previously supported rankings still supports them. Changes in ranked cell counts include Mumbai cafe 18 to 19. 12 preset windows have zero mapped observations and still show a dated, unranked result. The refresh preserved the separate Kalyan fallback and the custom-only Ralegan Siddhi window. The API package now includes the Kalyan attribution notice.

All 46 API tests, Ruff checks, and four desktop and mobile Playwright regressions passed. All 375 preset HTTP analyses matched the bundled audit. All 126 custom bakery HTTP analyses loaded a renewed snapshot. Nearby Pune ranked 29 areas from the renewed fallback. Production browser checks showed Pune's 36 ranked café areas and Kalimpong's dated empty result through all four map appearances. The normal local Discover proxy returned the same renewed dataset for Pune. The rebuilt API wheel contains all 251 renewed snapshots and all three attribution notices.

Field verification of business activity, customer counts, rents, and property availability remains open. Next product milestone is evidence-grounded Q&A for the current analysis. Continue snapshot renewal before the ranking cutoff. The original master prompt was read from the supplied attachment because the repository has no `docs/MASTER_PROMPT.md`.

## Location Feasibility removed

Removed the selected-area cost action, the standalone calculator page, and the cost-autofill API. Discover continues to show the shortlisted areas, map evidence and data dates, and supports photos, comparisons, On-Site Checks, and reports. Business-plan autofill remains available for location searches.

The production web build, formatting, lint, and type checks passed. All 46 API tests and Ruff checks passed. All 12 targeted desktop and mobile browser cases passed across two runs. The two custom autofill cases reached the default timeout in the parallel run and passed in the sequential rerun. The Pune shortlist kept its evidence and both actions at desktop, mobile, and 320-pixel widths. The retired web page and API return 404, and the rebuilt API package excludes the calculator module. The active Discover proxy returned 36 ranked areas and a dated map source for a Pune café search.

## Small-place coverage and verified empty snapshots

Added 36 small-place samples in previously uncovered GeoNames districts or divisions across 14 states. The sample uses one fully covered window per district group and a positive catalog population up to 5,000. Population served only as the sampling criterion. The national audit now counts 125 preset sample places, with dated evidence in 116 named district or division groups. At least one local sample supports a ranking in 66 groups, up from 62.

| Extract | New small-place windows | Ranked in at least one preset | Verified empty preset windows |
| --- | ---: | ---: | ---: |
| Central | 12 | 1 | 7 |
| Eastern | 12 | 0 | 2 |
| North-Eastern | 12 | 3 | 2 |

Narendranagar and Hill Town each gained one ranked grocery area. Basar gained two grocery areas, and Murhari gained one pharmacy area. The remaining windows stay unranked. The Eastern extract also verified Kalimpong’s empty preset window, which the previous importer had omitted. Kalimpong’s existing custom snapshot stays available.

The verified regional refresh keeps empty preset and custom snapshots with dates and attribution. The dashboard distinguishes a reviewed sample with zero mapped places from a source outage. Individual empty areas explain why they have no score.

The six published Geofabrik checksums still matched the bundled extracts when checked on 3 December. The added samples use data dated 2 December 2026 at 02:28 IST and share the 9 December 2026 at 02:28 IST ranking cutoff. Renewal needs a newer upstream extract. [Geofabrik India extracts](https://download.geofabrik.de/asia/india.html)

All 52 API tests and 38 desktop and mobile Playwright tests passed. Web lint, formatting, type checks, and the production build passed. All 375 bundled preset analyses matched the coverage audit. Browser checks showed one ranked grocery area in Narendranagar and a dated empty result in Kalimpong across all four map appearances. The local development proxy also returned the empty Kalimpong snapshot with zero ranked areas. The API wheel contains all 74 reviewed snapshot files, including the existing Kalimpong custom snapshot.

**Next milestone.** Renew the regional batches when newer extracts are available. The next product milestone is a grounded Q&A workflow that uses the current analysis and cites its evidence. Field validation of mapped businesses, customer activity, and rent remains open.

## Central coverage and Western evidence renewal

Added 24 Central Zone preset and custom sample windows across Madhya Pradesh, Chhattisgarh, Uttar Pradesh, and Uttarakhand. Smaller places include Sanchi, Pachmarhi, Orchha, Chitrakoot Dham, and Bageshwar. The published Central extract matched MD5 `df91fa18f98911159f335c824ef1c794`. [Geofabrik Central Zone](https://download.geofabrik.de/asia/india/central-zone.html)

Refreshed the existing Western preset samples for Kalyan, Mumbai, Pune, Nashik, and Igatpuri. Added preset coverage for Ahmedabad, Surat, and Vadodara and custom coverage for Ralegan Siddhi. Ralegan Siddhi still has no preset snapshot. The refreshed Mumbai snapshot has 1,033 mapped records and keeps 18 café, 24 pharmacy, and 26 grocery areas ranked. The Western extract matched MD5 `8d0431c89a3a3161dbe86115aabb3c6d`. Both extracts were current to 2 December 2026 at 02:28 IST. [Geofabrik Western Zone](https://download.geofabrik.de/asia/india/western-zone.html)

The national audit now shows 88 preset sample places and bundled evidence in 79 of 761 named GeoNames district or division groups. At least one local sample supports a ranking in 62 groups, up from 45.

| Place | State | Mapped preset records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | --- | ---: | ---: | ---: | ---: |
| Bhopal | Madhya Pradesh | 228 | 1 | 11 | 3 |
| Indore | Madhya Pradesh | 987 | 1 | 45 | 8 |
| Ujjain | Madhya Pradesh | 36 | 0 | 2 | 1 |
| Jabalpur | Madhya Pradesh | 98 | 1 | 0 | 1 |
| Gwalior | Madhya Pradesh | 108 | 1 | 1 | 4 |
| Satna | Madhya Pradesh | 16 | 0 | 0 | 0 |
| Sanchi | Madhya Pradesh | 2 | 0 | 0 | 0 |
| Pachmarhi | Madhya Pradesh | 13 | 2 | 0 | 2 |
| Orchha | Madhya Pradesh | 4 | 0 | 0 | 0 |
| Raipur | Chhattisgarh | 303 | 6 | 3 | 21 |
| Bilaspur | Chhattisgarh | 117 | 1 | 0 | 4 |
| Jagdalpur | Chhattisgarh | 23 | 0 | 0 | 0 |
| Dhamtari | Chhattisgarh | 30 | 0 | 0 | 0 |
| Mahasamund | Chhattisgarh | 16 | 0 | 0 | 0 |
| Lucknow | Uttar Pradesh | 250 | 4 | 2 | 6 |
| Varanasi | Uttar Pradesh | 308 | 1 | 2 | 16 |
| Agra | Uttar Pradesh | 444 | 9 | 6 | 17 |
| Prayagraj | Uttar Pradesh | 286 | 7 | 11 | 10 |
| Mathura | Uttar Pradesh | 65 | 0 | 0 | 0 |
| Chitrakoot Dham | Uttar Pradesh | 17 | 0 | 4 | 0 |
| Dehradun | Uttarakhand | 192 | 2 | 8 | 14 |
| Rishikesh | Uttarakhand | 120 | 0 | 3 | 4 |
| Mussoorie | Uttarakhand | 31 | 1 | 0 | 2 |
| Bageshwar | Uttarakhand | 9 | 0 | 0 | 0 |

The new `preset_refresh_plan` groups configured preset snapshots by source and date and lists each batch’s rankable-until time. The default due window is two days and can be changed with `--refresh-within-days`. The baseline flagged Mumbai for 5 December at 05:30 IST. The renewed batch moves that deadline to 9 December at 02:28 IST. The other bundled preset groups share that deadline.

All 51 API tests, Ruff lint and formatting, and six targeted desktop and mobile Playwright tests passed. All 264 bundled preset place-category results matched the audit. Browser checks verified Bhopal’s 11 ranked pharmacy areas and Sanchi’s unranked café view across all four map appearances with source attribution. The Bhopal bakery profile returned three ranked areas. The API wheel contains all 65 Central and Western candidate snapshots.

**Next milestone.** Run another regional refresh before the shared 9 December deadline and expand sampling in rural districts with little dated evidence. Field validation of mapped businesses, customer activity, and rent remains open.

## Repeatable regional refresh and Northern coverage

Added `python -m bizspot.refresh_region` to check the publisher checksum and GeoJSON boundary, build preset and custom snapshots in one PBF scan, and prepare a combined candidate directory. The comparison report records the configured baseline, candidate ranks by preset, provenance, and the source's ranking eligibility deadline. Candidate output inherits the selected parent folder's permissions so other processes can open it on Windows.

Ran the workflow on 13 local windows across Delhi, Haryana, Rajasthan, Chandigarh, Punjab, Himachal Pradesh, Jammu and Kashmir, and Ladakh. The extract was current to 2 December 2026 at 02:28 IST and matched the publisher MD5 `edfbf2e877d4769cf33b8ce8a529f7b4`. The source reaches the seven-day ranking age limit on 9 December 2026 at 02:28 IST. [Geofabrik Northern Zone](https://download.geofabrik.de/asia/india/northern-zone.html)

Bundled 13 preset and 13 custom snapshots. The national audit now shows 61 preset sample places. Of the 761 named GeoNames district or division groups, 54 have bundled evidence and 45 have at least one ranked local sample. The previous audit recorded 33 groups with a ranked sample.

| Place | State or union territory | Mapped preset records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | --- | ---: | ---: | ---: | ---: |
| Delhi | Delhi | 806 | 15 | 11 | 26 |
| Gurugram | Haryana | 307 | 1 | 14 | 7 |
| Jaipur | Rajasthan | 648 | 7 | 16 | 18 |
| Jodhpur | Rajasthan | 181 | 4 | 7 | 8 |
| Ajmer | Rajasthan | 71 | 1 | 0 | 1 |
| Chandigarh | Chandigarh | 328 | 4 | 4 | 13 |
| Amritsar | Punjab | 158 | 1 | 3 | 5 |
| Ludhiana | Punjab | 454 | 3 | 1 | 10 |
| Shimla | Himachal Pradesh | 100 | 5 | 7 | 1 |
| Palwal | Haryana | 69 | 0 | 2 | 0 |
| Najafgarh | Delhi | 136 | 0 | 5 | 4 |
| Srinagar | Jammu and Kashmir | 276 | 7 | 23 | 9 |
| Leh | Ladakh | 78 | 2 | 2 | 3 |

All 51 API tests, Ruff checks, and six targeted desktop and mobile map regressions passed. The refresh tests covered checksum mismatches, incomplete coverage boundaries, a single extraction pass, and cleanup after a failed candidate. The rebuilt Windows candidate opened in a separate process. All 183 preset API results matched the national audit. Playwright verified Delhi’s 15 ranked café areas and Palwal’s unranked café view with source attribution across all map appearances. The Delhi bakery profile returned 14 ranked areas. The API wheel includes the refresh command, the 26 Northern snapshots, and both attribution notices.

**Next milestone.** Use the workflow on a Central Zone batch with smaller places and refresh existing samples before their ranking deadlines. District-wide field verification, customer activity, and rent are still open.

## Eastern Zone evidence and nearby search coverage

Audited 18 local windows across Bihar, Jharkhand, Odisha, and West Bengal. The API bundles 17 preset snapshots and 18 custom snapshots. Kalimpong had no mapped preset records and stays unranked for presets with the snapshot-only API. The extract was current to 2 December 2026 at 02:28 IST. The PBF matched Geofabrik's published MD5 `d3c4c4403542b2e97e680006ef3abe8f`, and the extract polygon contains every selected evidence window. [Geofabrik Eastern Zone](https://download.geofabrik.de/asia/india/eastern-zone.html)

The national audit now counts 48 bundled preset sample places. Of 761 named GeoNames district or division groups, 42 have at least one bundled sample and 33 have at least one ranked sample. Before this refresh, 23 had a ranked sample.

| Place | State | Mapped preset records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | --- | ---: | ---: | ---: | ---: |
| Kolkata | West Bengal | 529 | 12 | 20 | 15 |
| Durgapur | West Bengal | 41 | 0 | 0 | 2 |
| Kalimpong | West Bengal | 0 | 0 | 0 | 0 |
| Bolpur | West Bengal | 25 | 1 | 1 | 2 |
| Bhubaneswar | Odisha | 230 | 0 | 10 | 12 |
| Cuttack | Odisha | 213 | 3 | 0 | 5 |
| Puri | Odisha | 42 | 0 | 0 | 0 |
| Konarka | Odisha | 14 | 0 | 0 | 0 |
| Koraput | Odisha | 20 | 0 | 0 | 0 |
| Ranchi | Jharkhand | 191 | 4 | 9 | 16 |
| Jamshedpur | Jharkhand | 71 | 1 | 0 | 6 |
| Deoghar | Jharkhand | 68 | 0 | 0 | 1 |
| Patna | Bihar | 360 | 11 | 13 | 13 |
| Gaya | Bihar | 80 | 3 | 1 | 2 |
| Madhubani | Bihar | 31 | 0 | 0 | 0 |
| Bodh Gaya | Bihar | 68 | 1 | 2 | 1 |
| Rajgir | Bihar | 8 | 0 | 0 | 0 |
| Phulbani | Odisha | 5 | 0 | 0 | 0 |

Nearby searches can use the covered part of a dated snapshot during a live provider outage. The requested radius and map grid stay intact. A cell needs complete snapshot coverage within 600 metres of its centre before the existing freshness and scoring checks apply. The dashboard and printable report flag partial coverage. The selected area explains when it falls outside full coverage.

The public 5 km Pune test returned 17 ranked café areas and left 18 cells outside full local coverage unranked. Bhubaneswar returned 10 pharmacy and 12 grocery rankings. The Kolkata bakery profile returned three ranked areas. All 144 bundled preset place-category results matched the snapshot-only API.

All 47 API tests and Ruff lint passed. Playwright covered 38 desktop and mobile cases across the full run and the corrected nearby-test rerun. The real browser checks verified Bhubaneswar’s source attribution and Pune’s coverage note in all four map appearances and in the printable report. The normal local dashboard proxy also returned the 17 ranked Pune results after the API reload. The API wheel contains all 35 new snapshots and both attribution notices. ESLint, Prettier, TypeScript, and the production build passed.

**Next milestone.** Make the checksum, boundary checks, batch import, and coverage comparison repeatable across regions. Use that workflow for a Northern Zone sample and refresh current snapshots before they age out of ranking eligibility. On-Site Checks are still needed for mapped businesses, customer activity, and rent.

## Southern Zone evidence refresh

Bundled dated preset and custom snapshots for 15 local windows across Andhra Pradesh, Karnataka, Kerala, Puducherry, Tamil Nadu, and Telangana. This batch includes smaller places such as Araku Valley, Madikeri, Munnar, and Kodaikanal. Every window fits inside the extract's verified coverage polygon. The extract was current to 2 December 2026 at 02:28 IST and matched the published MD5 `15b2b9d2a811a9c5fa7deef268fe7fbc`. [Geofabrik Southern Zone](https://download.geofabrik.de/asia/india/southern-zone.html)

The national audit now counts 31 preset sample locations. Of the 761 named GeoNames district or division groups, 27 have bundled samples and 23 have at least one ranked sample. Before this refresh, nine had a ranked sample. Counts represent local map windows.

| Place | State or union territory | Mapped preset records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | --- | ---: | ---: | ---: | ---: |
| Bengaluru | Karnataka | 2420 | 54 | 49 | 54 |
| Mysuru | Karnataka | 457 | 21 | 19 | 23 |
| Madikeri | Karnataka | 41 | 1 | 4 | 1 |
| Kochi | Kerala | 757 | 10 | 9 | 24 |
| Munnar | Kerala | 53 | 2 | 1 | 5 |
| Kalpatta | Kerala | 119 | 0 | 0 | 11 |
| Chennai | Tamil Nadu | 824 | 17 | 18 | 17 |
| Coimbatore | Tamil Nadu | 610 | 14 | 24 | 28 |
| Kodaikanal | Tamil Nadu | 43 | 0 | 3 | 1 |
| Thanjavur | Tamil Nadu | 192 | 3 | 8 | 7 |
| Hyderabad | Telangana | 788 | 24 | 24 | 42 |
| Warangal | Telangana | 366 | 4 | 16 | 11 |
| Visakhapatnam | Andhra Pradesh | 129 | 0 | 3 | 0 |
| Araku Valley | Andhra Pradesh | 10 | 0 | 0 | 0 |
| Puducherry | Puducherry | 482 | 9 | 23 | 31 |

All 47 API tests and Ruff checks passed. All 93 preset place-category results matched the snapshot-only API. The Bengaluru bakery profile returned 54 ranked areas. Desktop and mobile Playwright checks verified Bengaluru's 54 ranked café areas and Araku Valley's unranked café view, both with source dates and links. The API wheel contains the 30 new snapshot files and both attribution notices.

**Remaining work.** Add and audit an Eastern Zone sample in underrepresented districts, with smaller places included. Plan repeatable refreshes before the current evidence ages out of ranking eligibility. On-Site Checks are still needed for mapped businesses, customer activity, and rent.

## Map evidence across all appearances

MapLibre layers now initialize when the style is ready. The area grid and place markers can render while street, satellite, or terrain tiles are still loading. The appearance selector preserves the current map view and does not repeat the analysis. Competitor, customer-place, and transit views keep a lighter area grid that users can still select. The selected area has a high-contrast outline, and OpenStreetMap evidence stays credited on every appearance.

All 38 Playwright checks passed across desktop and mobile. The regression delayed satellite tiles, opened the same competitor marker over all four appearances, and selected an area from the Competitors view. A separate browser smoke check showed real Pune café evidence with 36 ranked areas and 106 mapped competitors. Street, satellite, and terrain providers returned live tiles on desktop, and satellite returned live tiles on mobile. ESLint, Prettier, TypeScript, and the production build passed.

## District coverage audit and North-Eastern snapshots

On 2 December 2026, added `python -m bizspot.audit_coverage` to inventory searchable places and replay the app's preset scoring rules against its configured offline snapshots. The report shows 549,061 places across 36 named states and union territories, with 761 named GeoNames district or division groups. Of those groups, 12 contain a bundled preset sample and nine have at least one ranked sample. Before the refresh, three had a ranked sample. The audit keeps the 2,719 places without a district label in separate rows. Each score represents a local map window.

Bundled preset and custom snapshots for 11 places across seven North-Eastern states. All evidence windows were checked against the provider's coverage polygon. The source timestamp was 2 December 2026 at 02:28 IST, and the PBF matched the published MD5 `be10c8f643c0a154cbee1a1d01aa630d`. [Geofabrik North-Eastern Zone](https://download.geofabrik.de/asia/india/north-eastern-zone.html)

| Place | Mapped preset records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | ---: | ---: | ---: | ---: |
| Guwahati | 638 | 19 | 27 | 22 |
| Dibrugarh | 52 | 0 | 0 | 0 |
| Shillong | 138 | 12 | 4 | 11 |
| Cherrapunjee | 10 | 0 | 0 | 1 |
| Imphal | 111 | 1 | 4 | 1 |
| Aizawl | 32 | 0 | 0 | 1 |
| Agartala | 40 | 0 | 0 | 3 |
| Kohima | 43 | 0 | 0 | 0 |
| Khonoma | 2 | 0 | 0 | 0 |
| Itanagar | 20 | 0 | 2 | 0 |
| Ziro | 13 | 0 | 0 | 0 |

All 47 API tests and Ruff checks passed. All 48 bundled preset place-category combinations matched the snapshot-only API. The Guwahati bakery profile returned 19 ranked areas from the custom snapshot. Desktop and mobile Playwright checks verified the source links and the ranked Guwahati and unranked Khonoma café views. Ralegan Siddhi remained unranked with the snapshot-only API. The API wheel contains the audit module, all 22 regional snapshots, and both attribution notices.

The audit runs offline with the same loader, timestamp rules, and category scoring as the API. It uses GeoNames labels as grouping keys and suggests a catalog place to sample in groups without a ranked result. The report excludes live evidence and keeps custom profiles out of the preset totals.

**Remaining work.** Wider dated coverage depends on additional verified extracts. On-Site Checks are still needed to assess mapped businesses, operating status, customer activity, and rent. The next milestone is a Southern Zone sample across underrepresented districts, including smaller places, followed by the same audit.

## Dashboard search cleanup

Added type-ahead place suggestions with district labels and keyboard selection. Place search stays full width on phones and preserves the current selection during typing. The dashboard shows saved On-Site Checks after the first save and opens source details from **About the data**. The previous production build, lint, type and format checks, and all 36 browser tests passed. A live Pune search returned and selected a real catalog entry.

## Map appearances and street photos

Added Streets, Satellite, Terrain and Evidence only appearances. The map retains the chosen appearance when the place or search bounds change. Evidence filters remain available on top of the selected background. Users can pick a point or open photos from a shortlisted area or marker. The dialog shows nearby processed public KartaView images with browsing, zoom and pan, capture dates where available, distance and attribution. A key-free Google Maps link opens interactive Street View where Google has coverage.

All 46 API tests and 34 desktop and mobile browser checks passed, along with Ruff, ESLint, Prettier, TypeScript, and the production build. Satellite and terrain rendered real tiles on desktop and mobile. The live lookup returned 12 photos for the Bengaluru test spot and two for the Delhi spot. A real Bengaluru photo rendered in the viewer and supported zoom, drag and next-photo navigation. A Pune test spot returned an empty result.

## Custom business ideas and map views

The dashboard accepts custom business ideas through plan autofill. Groq proposes directly comparable OpenStreetMap business types and customer-place indicators, then the app validates the criteria. Users can edit the customer-place types before analysis. The map offers Overview, Ranked areas, Competitors, Customer places, and Public transit, with optional street tiles. The analysis preserves its evidence eligibility rules and uses live or dated snapshot records for custom businesses. A compatible custom snapshot keeps the original local map tags so different business ideas can be evaluated against the same source.

Built eight custom snapshots from the checksum-verified Geofabrik Western Zone extract dated 1 December 2026 at 02:56 IST. The cities are Ahmedabad, Igatpuri, Kalyan, Mumbai, Nashik, Pune, Surat, and Vadodara. Replayed bakery, hair salon, gym, and bicycle repair criteria against all eight locations. Through the dashboard API, Groq mapped a Pune bicycle-repair plan to shop=bicycle with campuses and offices as customer indicators. The dated fallback returned seven comparable mapped businesses and seven ranked areas.

All 44 API tests and 32 desktop and mobile Playwright checks passed, along with Ruff, ESLint, Prettier, TypeScript, and the production build. Real map views were checked at both widths. The API wheel includes the eight custom snapshots and attribution.

## On-Site Check workflow

Added a field checklist to selected map areas, including unranked areas. It records the visit date and time in IST, observed customer locations and similar businesses, timed foot traffic, sourced asking-rent quotes, and notes for map discrepancies. A check is editable and saved per area and category in the current browser. **Saved On-Site Checks** shows those records from the dashboard even when the original nearby grid is no longer available. The selected area’s printable report labels it as a visitor observation and shows the map dataset date used for comparison.

All 39 API tests and 30 Playwright checks passed. The final desktop and mobile checks also verified saved history after reload without a new analysis and reports for two separate areas. Ruff, ESLint, Prettier, TypeScript, and the production build passed. A test PDF included a synthetic visit.

Physical visits across ranked and unranked areas and the resulting review of anchor assumptions remain pending.

## Western Zone evidence refresh

The PBF importer now refreshes a group of GeoNames places in one pass. It stages the snapshots and a coverage report together, then publishes them in a new directory. The report uses the API's current ranking rules and includes the source dates, evidence bounds, and counts by place and category.

The Geofabrik Western Zone extract matched its published checksum. Its coverage polygon contains all four evidence windows. The extract was current to 1 December 2026 at 02:56 IST.

| Place | Mapped records | Café ranked cells | Pharmacy ranked cells | Grocery ranked cells |
| --- | ---: | ---: | ---: | ---: |
| Pune | 1,052 | 36 | 28 | 34 |
| Nashik | 278 | 4 | 1 | 0 |
| Igatpuri | 12 | 0 | 0 | 2 |
| Ralegan Siddhi | 0 | 0 | 0 | 0 |

There are 72 cells per place and category. Pune, Nashik, and Igatpuri now have bundled snapshots. Ralegan Siddhi remains searchable and has no snapshot because the extract contained zero supported records in its evidence window. The snapshot-only API leaves its grid unranked. Wider evidence coverage and physical visits remain open.

The snapshot-only API matched the audit in all 12 place and category combinations and still loaded Kalyan and Mumbai. The API wheel contains the snapshots and attribution notice. All 39 API tests and 28 desktop and mobile Playwright checks passed, along with Ruff, ESLint, Prettier, TypeScript, and the production build. Playwright used full Chromium after the Windows headless shell timed out opening pages.

## Location Feasibility from the shortlist

Choose **Check this area's costs** to open a location-specific estimate for the selected area within the dashboard. It keeps the map score or unranked status and the source date visible. The business-plan rent budget stays separate from the proposed rent. The estimate shows a break-even sales target even with no forecast, then compares monthly outcomes after expected sales are entered. It flags an over-budget rent and shows what rent the business could cover when the estimate falls short. Users can return to the same shortlist to check another area.

Desktop and mobile checks verified the break-even target with no sales forecast, the rent-budget comparison, the adjusted monthly loss and the switch to unranked evidence.

## Cost calculator and dashboard forms

The Cost calculator replaces Stress test in navigation. It can fill editable figures from a cost and sales note via Groq, then calculate monthly profit, daily break-even sales and maximum monthly rent from the six assumptions. Manual entry and the example work without Groq. The dashboard keeps the selected location in place during search, gives blank fields examples, and aligns the business-plan actions with the form.

All 36 API tests, lint, formatting, type checking and the production build passed. A live Groq request through the web app filled all six figures from an example note. Desktop and mobile browser checks passed for the location switch, partial cost autofill and manual fallback.

## Current location and nearby areas

The dashboard can show a browser-provided location and find recommended areas within an adjustable 1–5 km radius. The default is 3 km. Plan autofill selects **My location** when the plan leaves the place blank and the user has allowed browser location access. An explicitly chosen search result stays selected when the plan has no place. Named places retain their own analysis mode. A location mentioned but unresolved in a business plan needs confirmation, and a denied or too-approximate position can be replaced by manual search. Nearby rankings use the same evidence rules and can use dated snapshots with full coverage.

A browser smoke test with a simulated Mumbai position produced 17 scored café areas within 3 km from 758 mapped records in the dated snapshot. It displayed the location marker and approximate distances. All 30 API tests, lint, type checking and the production build passed. Desktop and mobile browser checks confirmed nearby autofill of device coordinates, the adjustable radius, and manual search after denied permission.

The default-location follow-up passed eight desktop and mobile browser checks covering blank plans, named places, ambiguous names, and denied permission. The Groq request now allows up to 12 seconds for a response.

## Groq business-plan autofill

The requirements endpoint can use Groq structured outputs to fill editable dashboard filters. The API validates the response and resolves a mentioned place only when the India catalog finds a unique match. Location scoring continues to use the existing evidence pipeline. With no API key or an unavailable or invalid Groq response, the API uses local extraction.

A live Groq call through the dashboard API successfully filled a Pune café plan with INR 8 lakh investment, INR 27,000 monthly rent, students as customers, 650 sq ft, optional parking and wheelchair access. All 22 API tests and 16 desktop and mobile browser checks passed. Lint, formatting, type checking and the production build passed.

## Nationwide rural and district search

- Built a read-only SQLite catalog from the GeoNames India export dated 1 December 2026. Search now covers 549,061 populated places in all 36 states and union territories, with administrative labels for 546,342 places. All 7,321 previous IDs are present.
- Place search and PDF reports show district or division context where the source provides it. Users can narrow repeated names with a district or state. Ambiguous text leaves the location open for selection.
- Scoring still requires recent local OpenStreetMap evidence. Nationwide evidence refresh and district-level scoring coverage remain open.

The catalog passed SQLite integrity checks. All 14 API tests and 16 desktop and mobile browser checks passed. The production build passed, and the API wheel contains the database and attribution. Real browser checks found Khonoma in Nagaland and distinguished two same-name Rampur results in Shimla on mobile. Khonoma's live evidence was unavailable, so the dashboard left its grid unranked. The existing Mumbai snapshot still returned 1,032 mapped records and 18 scored café areas.

## Evidence-backed report milestone

The dashboard now opens a printable report from the current analysis. It includes up to six ranked areas, the selected area’s scoring factors and linked example records, the evidence source and license, the dataset and retrieval dates in IST, and the scoring version. It preserves unranked and unavailable states. Use **View report** and **Print or save PDF** to export from the browser.

Desktop and mobile checks used the bundled Mumbai café data. The exported A4 PDF contained the six leading areas, source dates, and clickable source links. Browser fixtures also covered unavailable evidence and reopening the analysis. Twelve API tests and sixteen browser checks passed. Worker preparation now skips unchanged files, which avoids a Windows file lock when running a build alongside the dev server.

Field verification, wider dated data coverage, and verified property workflows remain open.

## India-first dashboard and ranking update

- The dashboard opens with no city selected. Choose a city or town and business category before running an analysis.
- The shortlist focuses on scored areas, using nearby named map records where available. It explains when evidence is missing and shows the source date.
- The v2 grid requires a potential customer location and a similar mapped business within 600 m of each ranked area’s centre. Zero recorded similar businesses leaves that area unranked.

The dated Mumbai snapshot contains 1,032 mapped records. Its v2 results rank 18 café areas, 24 pharmacy areas and 26 grocery areas. The dated Kalyan snapshot ranks two grocery areas and leaves café and pharmacy areas unranked. The live API attempt for Pune at this milestone returned no evidence. Place search was verified in Pune, Kochi, Guwahati, Srinagar and Port Blair. Field validation is pending.

Twelve API tests and fourteen Playwright checks passed. Desktop and mobile smoke checks used the real location and analysis APIs and confirmed Mumbai’s 18 scored café areas.

## India-wide location milestone

- Added offline search for 7,321 GeoNames cities and towns across 36 states and union territories.
- Generalized the API, grid, map, evidence caching, and snapshot import to the selected Indian place.
- The public live Overpass endpoints tested here timed out. The bundled Kalyan and Mumbai snapshots support real analysis. Elsewhere, grids remain unranked when recent evidence is sparse or unavailable.
- Place search, the public evidence endpoint, and snapshot import require no paid API key.

- Under the original v1 rules, desktop and mobile Mumbai smoke tests used 1,032 mapped records and ranked 36 café cells. Eleven API tests and fourteen desktop and mobile Playwright checks passed. The Next.js build, lint, type, and formatting checks passed.

## Decision tools milestone

The financial stress test now compares a base month with slower sales and higher rent. All amounts are calculated in paise. Stressed sales are rounded down to whole transactions. Break-even sales divide fixed costs by the contribution per sale and round up. Unreachable break-even is shown when no positive sales volume can cover the costs. The calculator uses the figures entered on the page, and its example is illustrative.

Verification covered 8 API tests and 12 Playwright checks, plus a production build, type checking, lint, and formatting. The desktop and mobile smoke checks produced Rs 15,400 in modeled monthly operating profit after a 20% sales drop and 10% rent increase.

The data-source guide documents keyless options for India-wide analysis. Local field verification and verified property workflows remain open.

## Intelligence milestone

- Added a side-by-side comparison for two Kalyan grid cells with suitability, rank, evidence coverage, confidence, and factor scores.
- Added local scenarios that double the weight of customer anchors, mapped competition, or public transit. Users can compare scenario and baseline results, then select the corresponding cell on the map.
- Fixed selection synchronization. A map or comparison selection outside the first six results now appears in the main location list.

### Snapshot coverage audit

The bundled OpenStreetMap snapshot was dated 1 December 2026 at 02:56 IST. The original v1 audit replayed all three categories against its 159 records. There was no mapped office or verified rental evidence in the returned dataset.

| Category | Ranked cells out of 72 | Mapped competitors in the snapshot | Ranked cells with transit evidence |
| --- | ---: | ---: | ---: |
| Café | 6 | 5 | 4 |
| Pharmacy | 39 | 1 | 6 |
| Grocery | 13 | 2 | 4 |

The pharmacy profile ranked more cells with 125 mapped healthcare records as potential anchors. One mapped pharmacy provides thin competition evidence. The counts describe the snapshot and can miss businesses on the ground.

### Verification

- The production build, ESLint, TypeScript, and Prettier passed.
- Eight API tests and eight Playwright checks passed across desktop and mobile projects. Browser regression fixtures verified local recalculation, unranked cells, unavailable rent, and map/list synchronization without another analysis request.
- Desktop and mobile smoke tests with the bundled snapshot confirmed that doubling customer-anchor weight moved café cells C3 and C6 from ranks 1 and 2 to 5 and 6.

### Remaining work

Field verification is pending. Sample ranked and unranked cells for each category. Record the date, cell ID, observed anchors and competitors, closure or duplicate reports, and the source or survey method. Review category definitions and scoring assumptions after those checks. Additional decision tools are tracked in the roadmap.

---

# Foundation milestone

## Delivered

- Next.js and Tailwind landing page and responsive MapLibre dashboard.
- Local requirements extraction with confirmation, three Kalyan profiles, and the 72-cell scoring grid.
- Source evidence, confidence, map markers, and provider-outage and verified-listings empty states.
- OpenStreetMap adapter, timestamped snapshot support, optional PostGIS Compose service, Alembic migration, and CI configuration.

## Verification

- Eight Pytest checks cover parsing, validation, scoring, stale data, duplicates, outage handling, and snapshot identity.
- Four Playwright desktop and mobile tests cover the prompt handoff, requirement review, map worker, cell evidence, and retry. Browser fixtures are isolated from pilot data.
- Next.js production build, TypeScript, ESLint, Prettier, and Ruff passed. The production npm audit reported zero advisories.
- Alembic emitted the migration SQL. The local Docker daemon was unavailable for a live migration.
- Live Overpass requests failed from this environment. The app’s fallback uses Geofabrik’s OpenStreetMap Western Zone extract, verified against its published checksum. The snapshot’s replication time is 1 December 2026 at 02:56 IST. An API run under the original v1 rules returned 159 mapped records and ranked 6 café, 39 pharmacy, and 13 grocery cells.

## Commands run

- Ran Pytest, Ruff lint and format checks, Alembic offline SQL generation, and Uvicorn.
- Installed from the npm lockfile. Ran Next.js build and dev, ESLint, Prettier, TypeScript, Playwright, and the npm production audit.
- Verified the regional file checksum, ran the local import, and submitted an analysis for each category through the web proxy.
