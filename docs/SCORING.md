# Location grid scoring

`kalyan-grid-v2` retains the original pilot extent. `india-grid-v2` places a roughly 6.4 km by 6.9 km window around the selected GeoNames location. Both use a 72-cell grid. The engine evaluates mapped places within a straight-line 600 m radius of each centre. The radius approximates proximity and does not represent travel time.

| Factor | Weight | Normalization |
| --- | ---: | --- |
| Customer anchors | 45% | Count relevant category anchors against a pilot target, capped at 1. Café uses campuses and offices, pharmacy uses healthcare, and grocery uses schools and campuses. |
| Mapped competition | 30% | Start at 1 for two mapped competitors and decrease as the count moves away from two. The penalty scales by category. With zero nearby records this factor is unavailable because the actual number of similar businesses is unknown. |
| Public transit | 15% | Nearby mapped transit points divided by three, capped at 1. |
| Rent affordability | 10% | Unavailable until verified asking-rent evidence is connected. |

Coverage is the sum of supported weights. Rank only at 70% coverage or higher, with at least one potential customer location and one mapped business of the selected category within 600 m of the cell centre, and an OSM dataset timestamp within seven days. Suitability is the weighted mean over supported factors, rounded to 0–100. Confidence is limited even for ranked cells due to mapping coverage and lack of field verification. Discover and the report distinguish an expired dataset, a nearby search with no fully covered cell, an empty map sample, and insufficient observations. If a dataset is past the cutoff, its date explains the ranking gap even when it has zero observations.

Named landmarks are the nearest named mapped place used by an available scoring factor. They help identify areas on the map. Weights and caps are pilot hypotheses. They need field validation and sensitivity tests before expanding the scoring model.

## Custom business analysis

The confirmed business profile selects comparable OpenStreetMap tag pairs and the types of nearby places used as clues about customers. The custom grid applies the same evidence radius, source recency, and eligibility checks. Its initial demand factor caps at four mapped customer locations, and the comparable-business factor uses a fixed capacity of eight around a target of two. These are pilot assumptions shared across custom businesses. The browser shows the chosen indicators so users can review them.

## Decision Lab scenarios

Scenarios use the factor values and evidence eligibility returned by the current analysis. Choose customer anchors, mapped competition, or public transit to multiply its weight by two. Divide the weighted sum by the sum of supported weights and round to the nearest whole number. When a cell lacks the selected factor, the scenario uses that cell’s baseline score. Only cells eligible for the baseline receive a scenario rank. Sort by score, then evidence coverage, then grid ID.

The comparison shows both scores and ranks, with baseline evidence coverage and confidence. Map colors and the main results list show baseline suitability. Monthly rent is unavailable until verified evidence is connected. Scenario changes use the already-loaded results in the browser.

## Nearby radius analysis

Nearby mode uses the same factor weights and recency requirements. Candidate centres must fall within the selected straight-line radius and approximate India service area. The evidence query includes a 600 m margin for mapped places near boundary cells. Scores sort by suitability, evidence coverage, then distance when those scores tie. Distance is measured from the device location in a straight line.

## Field validation

Sample ranked and unranked cells across business categories. Review the dated map records, then record an **On-Site Check** for each visit. When practical, check businesses and potential customer locations within the same 600 m radius used by scoring, and describe any part of the area you could not reach. Record closures, duplicates, and missing places with enough detail to identify the map record. For foot traffic, record the actual count and minutes observed. Record the source of any asking-rent quote.

The saved check records the comparison dataset date and the area’s mapped customer and similar-business counts. Editing the check keeps that baseline. Use the selected area’s report to compare the original map evidence and the observations alongside the current analysis. Download the saved checks as CSV to compare observations across visits. Use the saved map dates and counts as the baseline, and keep a blank count distinct from a recorded zero. Review a sample before changing anchor profiles or ranking rules. Visitor observations are stored in the browser and scoring uses its existing map evidence.
