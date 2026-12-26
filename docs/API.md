# BizSpot API

The FastAPI server exposes [OpenAPI](http://127.0.0.1:8000/docs) for interactive inspection.

| Method and path | Behavior |
| --- | --- |
| `GET /health` | Check that the API process is responding. |
| `GET /v1/locations?q=Pune` | Search up to twelve Indian locations by place name. Add a district or state to narrow it, for example `q=Rampur, Shimla`. Results include a stable location ID, name, state or union territory, optional `district` and coordinates. GeoNames IDs remain supported. Supplementary OpenStreetMap place-node IDs use the node ID plus 100,000,000,000. For example, search `Turbhe, Navi Mumbai`. |
| `GET /v1/street-photos` | Send latitude and longitude for a selected spot. Returns up to 12 processed public KartaView frames within 500 m, including distance, coordinates, capture date when available, and attribution. The response distinguishes `ready`, `empty`, and `unavailable`. |
| `POST /v1/requirements` | Send `{"text":"A café in Pune with monthly rent of ₹30,000"}`. Receive editable fields, an identified Indian location when available, and an extraction method of `openrouter` or `local_rules`. OpenRouter is optional and uses a server-side key. BizSpot matches proposed places against the local India catalog. A recognized custom type adds a top-level nullable `business_profile`. |
| `POST /v1/analysis` | Send confirmed fields including `{"location_id":1259229,"category":"cafe"}`. A uniquely matched place name is also accepted. For shared names, use a qualified name such as `Kalyan, Thane` or send the chosen location ID. Receive the grid, matching places, supported factors, evidence metadata, and an opaque `analysis_id`. An area can include a landmark taken from a nearby named map record. |
| `POST /v1/analysis-questions` | Send `analysis_id` and either one `topic` (`top`, `area`, `competition`, `compare`, `gaps`) or one `question` of 3–240 characters. Optionally send the selected `area_id`. Receive `status` (`answered`, `insufficient`, `unsupported`), answer `lines`, a dated `source` when available, and source record `examples`. |
| `POST /v1/property-listings/search` | Send `analysis_id`. Return up to 20 verified, available properties inside that search, each with a review date and source link. Results omit private reviewer information. |
| `POST /v1/property-listings` | Send `analysis_id`, `address`, `postal_code`, `latitude`, `longitude`, integer `monthly_rent_inr`, integer `size_sqft`, `availability`, HTTPS `source_url` and `authorized: true`. Optional fields include `deposit_inr`, HTTPS `photo_url`, `verification_note`, and `contact` with `share_contact: true`. A 201 receipt carries `id` and `status: pending`. |

For a custom analysis, send the returned `business_profile` with the chosen place ID or a nearby search, leaving `category` null or omitted. A profile includes its display `name`, one to four exact OpenStreetMap `competitor_tags`, and one or more `customer_places` selected from campuses, schools, healthcare, offices, markets and shopping centres. A custom result returns `category: custom` and its profile. Matching comparable businesses have the `custom` point category. Preset clients can continue to send their existing category.

For nearby analysis, send `{"category":"cafe","nearby":{"latitude":19.076,"longitude":72.8777,"radius_km":3,"accuracy_m":50}}` to `POST /v1/analysis`. Radius defaults to 3 km and accepts whole kilometres from 1 to 5. Use one location mode per request. The response includes `nearby_radius_km`, a location with a null ID, and each area’s `distance_m`. The requirements endpoint returns `unresolved_location` when a named place needs confirmation.

Named and nearby searches can reuse an overlapping snapshot when live evidence is unavailable. A true `partial_coverage` flag means at least one cell lacks full saved map coverage within 600 metres. Affected cells keep null suitability and observation counts. Source bounds and sample size describe the retained overlap.

Invalid inputs return HTTP 422. An unavailable provider returns a valid result with status `unavailable` and unranked cells. Successful data retrieval without eligible rankings returns `limited`. Its `ranking_limit` is one of `stale_evidence` (past the ranking cutoff), `incomplete_coverage` (no cell has a complete evidence window), `empty_sample` (zero mapped places returned), or `insufficient_evidence` (nearby observations cannot support a score). Ranked and unavailable analyses return a null `ranking_limit`. Next.js exposes the location, street photo, requirements, analysis, analysis-question and property routes under `/api/v1/`.

Questions and public property actions reuse the loaded analysis without another map query. References are valid for up to 30 minutes and can end sooner at the ranking freshness cutoff or when the store reaches capacity. A missing or expired reference returns HTTP 404. The default cache lives in one API process. With `BIZSPOT_ANALYSIS_DB` configured, API processes on the same host can read the same references.

If the shared cache cannot save a result, analysis still returns the map data with `analysis_id: null`. Follow-ups for an existing reference return HTTP 503 while the cache cannot be read.

Property actions use the same analysis reference as questions. A normalized full unit address and PIN code may appear only once across pending and verified submissions. Attempts to resubmit the same active unit return HTTP 409. Trusted operators review through the local CLI or staff browser. Verified listings appear for 30 days after review while available. Public results include a contact only if publication consent was recorded.

## Staff moderation

All staff calls pass through `/api/v1/staff/` on the web app. Staff responses use `Cache-Control: no-store`. State-changing staff calls require the configured browser origin.

| Method and path | Behavior |
| --- | --- |
| `GET /v1/staff/session` | Report whether staff access is enabled and return the signed-in username when a session exists. |
| `POST /v1/staff/session` | Send `username` and `password`. On success the server sets an HttpOnly, SameSite=Strict session cookie. HTTPS staff origins use a Secure host-only cookie. |
| `DELETE /v1/staff/session` | Revoke the session and clear its cookie. |
| `GET /v1/staff/properties?status=pending` | Return the selected moderation queue for signed-in staff. Statuses are pending, verified, rejected and withdrawn. |
| `GET /v1/staff/properties/{id}` | Return private submission details and review history for signed-in staff. |
| `POST /v1/staff/properties/{id}/review` | Send `action`, `note`, `expected_status` and `expected_reviewed_at`. Availability is optional for verification. The server records the authenticated reviewer. A concurrent change returns HTTP 409. Partner records require an explicit `availability` value and a `field_check` for verification. |
| `GET /v1/staff/property-sources` | List enabled sources registered by the operator. |
| `POST /v1/staff/property-feeds/import` | Send `source_key` and a `listings` array. Return an outcome for each external ID. |

Public submission attempts use 15-minute windows with ceilings of five per analysis, twelve per client address and eighty across the local store. Staff sign-in has separate ceilings of five per client and username, eight per client, and eighty per store. A blocked request returns HTTP 429 with `Retry-After`. The limits apply across API processes sharing the same SQLite file.

### Partner batches

Send one to ten units per batch, with the complete request under the 8 KB limit. Each unit needs the property fields used for manual submissions, with `external_id` and timezone-aware `source_updated_at` in place of `analysis_id`. Use a stable external ID per unit and an HTTPS evidence link on the registered host. The following source, date and unit are examples.

```json
{
  "source_key": "partner-name",
  "listings": [
    {
      "external_id": "unit-12",
      "source_updated_at": "2026-12-07T10:30:00+05:30",
      "address": "Example Unit 12, Pune",
      "postal_code": "411005",
      "latitude": 18.5204,
      "longitude": 73.8567,
      "monthly_rent_inr": 24000,
      "size_sqft": 450,
      "availability": "available",
      "source_url": "https://broker.example.com/unit-12",
      "authorized": true
    }
  ]
}
```

A repeated record is unchanged and an older timestamp is skipped. Conflicting content with the same timestamp or an existing active address reports a conflict for that row. A newer accepted record replaces its predecessor and returns to pending review.

To verify, include `field_check` with `checked_on` (an India calendar date), `method` (`site_visit`, `owner_confirmation` or `broker_confirmation`), and integer `asking_rent_inr` matching the reported rent. Use a date on or after the source report and within 30 days. Public search can return `partner_name`, `partner_url`, `source_updated_at`, `field_checked_on` and `field_check_method` for reviewed records from an enabled source. Review notes and permission records stay private.
