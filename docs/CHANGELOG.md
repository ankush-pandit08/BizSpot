# Changelog

## Unreleased

- Removed Location Feasibility, the standalone calculator, and its cost-autofill endpoint. Area analysis continues to show rankings, map evidence, and On-Site Checks.

- Added one-pass batch imports from dated OpenStreetMap extracts, with a per-location and per-category coverage audit before activation. Bundled new snapshots for Pune, Nashik, and Igatpuri.

- Added permission-based nearby analysis, a current-location marker, and selectable 1–5 km search radii. Candidate areas show their distance and retain the recent-evidence requirement.

- Added optional OpenRouter-assisted business-plan autofill. The form stays editable, and local parsing remains available when OpenRouter cannot respond.

- Expanded offline location search from 7,321 to 549,061 GeoNames places. Added district labels and qualifiers to distinguish shared locality names while preserving GeoNames IDs.

- Added a printable business location report with the baseline shortlist, selected-area evidence, source dates, and limitations. Changing business category clears the previous result and its report.
- Reused unchanged MapLibre worker files during dev and build preparation to avoid Windows file locks.

- Opened the dashboard with an India overview and an explicit location choice. Scores now require nearby records of both potential customer locations and similar businesses. The results highlight named nearby places and explain missing data.

- Added nationwide Indian place search, per-location evidence and scoring grids, and a dated Mumbai OpenStreetMap snapshot.

- Added side-by-side cell comparison and client-side sensitivity scenarios for customer anchors, mapped competition, and public transit.
- Kept the selected cell visible in the location list when a map or comparison link selects it outside the first six results.
- Documented competition and transit coverage gaps in the bundled snapshot.

## 0.1.0

- Added the Kalyan landing page, requirement confirmation, and interactive analysis dashboard.
- Added the typed FastAPI pilot, OpenStreetMap provider, evidence metadata, and versioned suitability grid.
- Added optional PostGIS configuration, initial Alembic migration, and regression checks.
