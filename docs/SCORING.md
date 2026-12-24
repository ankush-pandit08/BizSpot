# Location grid scoring

`kalyan-grid-v2` retains the original pilot extent. `india-grid-v2` places a roughly 6.4 km by 6.9 km window around the selected GeoNames location. Both use a 72-cell grid. The engine evaluates mapped places within a straight-line 600 m radius of each centre. The radius approximates proximity and does not represent travel time.

| Factor | Weight | Normalization |
| --- | ---: | --- |
| Customer anchors | 45% | Count relevant category anchors against a pilot target, capped at 1. Café uses campuses and offices, pharmacy uses healthcare, and grocery uses schools and campuses. |
| Mapped competition | 30% | Start at 1 for two mapped competitors and decrease as the count moves away from two. The penalty scales by category. With zero nearby records this factor is unavailable because the actual number of similar businesses is unknown. |
| Public transit | 15% | Nearby mapped transit points divided by three, capped at 1. |
| Rent affordability | 10% | Unavailable until verified asking-rent evidence is connected. |

Coverage is the sum of supported weights. Rank only at 70% coverage or higher, with at least one potential customer location and one mapped business of the selected category within 600 m of the cell centre, and an OSM dataset timestamp within seven days. Suitability is the weighted mean over supported factors, rounded to 0–100. Confidence is limited even for ranked cells due to mapping coverage and lack of field verification. Discover and the report distinguish an expired dataset, a nearby search with no fully covered cell, an empty map sample, and insufficient observations. If a dataset is past the cutoff, its date explains the ranking gap even when it has zero observations. The evidence loader checks for recent alternatives before using an older live result or snapshot. A successful match on source date still needs local observations and full cell coverage to receive a score.

Named landmarks are the nearest named mapped place used by an available scoring factor. They help identify areas on the map. Weights and caps are pilot hypotheses. They need field validation and sensitivity tests before expanding the scoring model.

## Custom business analysis

The confirmed business profile selects comparable OpenStreetMap tag pairs and the types of nearby places used as clues about customers. The custom grid applies the same evidence radius, source recency, and eligibility checks. Its initial demand factor caps at four mapped customer locations, and the comparable-business factor uses a fixed capacity of eight around a target of two. These are pilot assumptions shared across custom businesses. The browser shows the chosen indicators so users can review them.

## Decision Lab scenarios

Scenarios use the factor values and evidence eligibility returned by the current analysis. Choose customer anchors, mapped competition, or public transit to multiply its weight by two. Divide the weighted sum by the sum of supported weights and round to the nearest whole number. When a cell lacks the selected factor, the scenario uses that cell’s baseline score. Only cells eligible for the baseline receive a scenario rank. Sort by score, then evidence coverage, then grid ID.

The comparison shows both scores and ranks, with baseline evidence coverage and confidence. Map colors and the main results list show baseline suitability. Monthly rent is unavailable until verified evidence is connected. Scenario changes use the already-loaded results in the browser.

## Nearby radius analysis

Nearby mode uses the same factor weights and recency requirements. Candidate centres must fall within the selected straight-line radius and approximate India service area. The evidence query includes a 600 m margin for mapped places near boundary cells. Scores sort by suitability, evidence coverage, then distance when those scores tie. Distance is measured from the device location in a straight line.

## Field validation

Sample ranked and unranked cells across business categories. Open **Map records to check on site** in the **On-Site Check** panel to see the centre, the current map dataset date and the individual records to verify. Then record a check for each visit. When practical, check businesses and potential customer locations within the same 600 m radius used by scoring, and describe any part of the area you could not reach. Record closures, duplicates, and missing places with enough detail to identify the map record. For foot traffic, record the actual count and minutes observed. Record the source of any asking-rent quote.

Mark the visit as full only if every reported place count covers the 600 m radius. For a partial visit, keep the counts and describe the parts checked. The saved check keeps the original dataset date, mapped customer and similar-business counts, and ranked or unranked status when edited. The report and CSV calculate observed minus mapped only for a full visit with both counts. Older checks may have blank coverage or ranking status. A blank comparison differs from a recorded zero.

For the first field review, choose a ranked and an unranked area for the same business category and compare them within the same dated analysis. Group the CSV by original ranking status and compare records with matching business criteria. The export records the customer location types and, for custom businesses, the map tags used to count similar businesses. Earlier custom checks without recorded criteria stay in history and remain independent of new analyses. Review closures, duplicates and missing places in the notes even when aggregate counts match, since different errors can cancel out. Keep partial visits for follow-up and exclude them from count-difference summaries. Review the observations before changing anchor profiles or ranking rules. Visitor observations are stored in the browser.

### Example field pair in Pune

The bundled café analysis dated 24 December 2026 at 02:51:27 IST includes two adjacent areas with different ranking outcomes. These are map baselines for visits. Open Pune in snapshot mode and use **Show all map areas** to select the unranked area. Check that the saved dataset date matches the table before comparing to these counts.

| Area | Centre (latitude, longitude) | Original ranking | Mapped customer locations | Mapped similar businesses |
| --- | --- | --- | ---: | ---: |
| B2 near Rangehills Corner | 18.537695, 73.833557 | Ranked | 4 | 2 |
| B3 near Krushi Mahavidyalay | 18.537695, 73.840821 | Unranked | 2 | 0 |

- **B2 customer locations**. The map sample contains 4 records. [Unnamed campus](https://www.openstreetmap.org/node/10172966010) · [Sierra Wireless India](https://www.openstreetmap.org/node/10302014828) · [College of Agricultural Banking](https://www.openstreetmap.org/way/159301385) · [Government Polytechnic Pune](https://www.openstreetmap.org/way/281883250)
- **B2 similar businesses**. The map sample contains 2 records. [Starbucks](https://www.openstreetmap.org/node/9402107553) · [RED MOON CAFE](https://www.openstreetmap.org/way/360234234)
- **B3 customer locations**. The map sample contains 2 records. [College of Agricultural Banking](https://www.openstreetmap.org/way/159301385) · [Krushi Mahavidyalay](https://www.openstreetmap.org/way/281844136)
- **B3 similar businesses**. The map sample contains 0 records. Check for places during the visit.

### Thane and Turbhe field review pairs

The snapshot dated 24 December 2026 at 02:51:27 IST contains adjacent ranked and unranked areas for all three presets in Thane and Turbhe. These pairs are ready for an initial local field review. Each cell contains mapped customer places and either one or more mapped similar businesses, or none. Coordinates and counts below come from the scoring engine.

| Place / category | Ranked cell, centre (lat, lon), mapped customer / similar | Unranked cell, centre (lat, lon), mapped customer / similar |
| --- | --- | --- |
| Thane café | E7 Talao Pali (19.193415, 72.978141), 4 / 1 | D6 ST Bus Stand - Khopat (19.200665, 72.970846), 1 / 0 |
| Thane pharmacy | D7 Shishu Gyan Mandir (19.200665, 72.978141), 15 / 2 | D8 R. T. O/ Central Jail (19.200665, 72.985437), 2 / 0 |
| Thane grocery | A6 Vasant Vihar (19.222415, 72.970846), 7 / 2 | B6 Voltas Gate (19.215165, 72.970846), 4 / 0 |
| Turbhe café | E2 NMMT Stop (19.074995, 72.991673), 3 / 1 | D2 Rajiv Gandhi College (19.082245, 72.991673), 1 / 0 |
| Turbhe pharmacy | A4 Koparkhairane NMMT Bus Station (19.103995, 73.006251), 9 / 1 | B4 Saraswati Skin and Eye Care Centre (19.096745, 73.006251), 7 / 0 |
| Turbhe grocery | G5 Western College of Commerce & Business Management (19.060495, 73.013540), 5 / 1 | F5 NMMC School (19.067745, 73.013540), 6 / 0 |

Open the named location and matching category, enable all map areas, and use **On-Site Check** for each cell. Confirm the source timestamp before recording the baseline. Check the full 600 m radius when practical. Record known closures, missing businesses and duplicate records as well as the aggregate counts. Repeat on different weekdays or times to compare footfall. Store the observations and export the CSV, grouping comparable complete visits by location, category, source date and original ranking status. Field observations are still pending.
