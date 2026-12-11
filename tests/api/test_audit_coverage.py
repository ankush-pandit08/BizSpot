import hashlib
import json
import sqlite3
from datetime import UTC, datetime, timedelta

from bizspot import locations
from bizspot.audit_coverage import audit_coverage
from bizspot.locations import evidence_bounds, get_location
from bizspot.provider import EXTRACT_URL, OverpassProvider, build_query, custom_snapshot_digest

NOW = datetime(2026, 12, 1, 12, tzinfo=UTC)


def make_catalog(path):
    with sqlite3.connect(path) as catalog:
        catalog.executescript("""
            CREATE TABLE areas (id INTEGER PRIMARY KEY, region TEXT, district TEXT, search_key TEXT);
            CREATE TABLE places (id INTEGER PRIMARY KEY, name TEXT, lon REAL, lat REAL,
                population INTEGER, area_id INTEGER);
            INSERT INTO areas VALUES (1, 'Region A', 'Shared District', ''),
                (2, 'Region B', 'Shared District', ''), (3, 'Region B', NULL, ''),
                (4, 'India', NULL, '');
            INSERT INTO places VALUES (1, 'Fresh Town', 73.1, 19.2, 100, 1),
                (2, 'Other Town', 73.2, 19.3, 0, 1), (3, 'Old Town', 75.1, 20.1, 10, 2),
                (4, 'Largest Town', 75.4, 20.4, 200, 2), (5, 'No District', 76, 21, 0, 3),
                (6, 'No Region', 77, 22, 0, 4);
        """)


def write_snapshot(path, id_, age_days, *, custom=False, empty=False):
    place = get_location(id_)
    bounds = evidence_bounds(place)
    lon, lat = place.center
    payload = {
        "retrieved_at": NOW.isoformat(),
        "provider_url": EXTRACT_URL,
        "query_sha256": (
            custom_snapshot_digest(bounds)
            if custom
            else hashlib.sha256(build_query(bounds).encode()).hexdigest()
        ),
        "payload": {
            "osm3s": {"timestamp_osm_base": (NOW - timedelta(days=age_days)).isoformat()},
            "elements": [
                {
                    "type": "node",
                    "id": 100,
                    "lat": lat,
                    "lon": lon,
                    "tags": {"amenity": "cafe"},
                },
                {
                    "type": "node",
                    "id": 200,
                    "lat": lat,
                    "lon": lon,
                    "tags": {"amenity": "college"},
                },
            ],
        },
    }
    if empty:
        payload["payload"]["elements"] = []
    path.write_text(json.dumps(payload), encoding="utf-8")


def test_coverage_keeps_catalog_search_and_ranked_samples_distinct(tmp_path, monkeypatch):
    catalog = tmp_path / "places.sqlite3"
    make_catalog(catalog)
    monkeypatch.setattr(locations, "CATALOG_PATH", catalog)
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_DIR", str(tmp_path))
    monkeypatch.setenv("BIZSPOT_CUSTOM_SNAPSHOT_DIR", str(tmp_path / "no-custom"))
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_PATH", str(tmp_path / "no-legacy.json"))
    write_snapshot(tmp_path / "1.json", 1, 2)
    write_snapshot(tmp_path / "3.json", 3, 8)
    (tmp_path / "5.json").write_text("invalid snapshot", encoding="utf-8")
    (tmp_path / "8765.json").write_text("unmatched snapshot", encoding="utf-8")
    (tmp_path / "coverage.json").write_text("batch manifest", encoding="utf-8")

    provider = OverpassProvider()
    report = audit_coverage(provider, as_of=NOW)
    assert report["generated_at"] == NOW.isoformat()
    assert report["region_count"] == 2
    assert report["unknown_snapshot_ids"] == [8765]
    summary = report["summary"]
    assert summary["searchable_places"] == 6
    assert summary["searchable_places_without_region"] == 1
    assert summary["searchable_places_without_district"] == 2
    assert summary["catalog_districts"] == 2
    assert summary["places_with_usable_snapshots"] == 2
    assert summary["places_with_snapshot_files"] == 3
    assert summary["districts_with_ranked_samples"] == 1
    assert summary["categories"]["cafe"]["places_with_ranked_cells"] == 1
    assert summary["categories"]["pharmacy"]["ranked_cell_results"] == 0

    rows = {(row["region"], row["district"]): row for row in report["areas"]}
    fresh = rows["Region A", "Shared District"]["snapshots"][0]
    assert fresh["state"] == "recent"
    assert fresh["source"]["sample_size"] == 2
    assert fresh["categories"]["cafe"]["ranked_cells"] > 0
    second = rows["Region B", "Shared District"]
    assert second["snapshots"][0]["state"] == "old"
    assert second["categories"]["cafe"]["ranked_cell_results"] == 0
    assert second["next_sample_candidate"]["id"] == 4
    invalid = rows["Region B", None]
    assert invalid["snapshots"][0]["state"] == "unavailable"
    assert "next_sample_candidate" not in invalid

    plan = report["preset_refresh_plan"]
    assert plan["lookahead_days"] == 2
    assert plan["unavailable_snapshot_ids"] == [5]
    expired, current = plan["batches"]
    assert expired["provider_url"] == current["provider_url"] == EXTRACT_URL
    assert expired["status"] == "expired"
    assert current["status"] == "current"
    assert current["rankable_until"] == (NOW + timedelta(days=5)).isoformat()
    assert [place["id"] for place in expired["locations"]] == [3]
    assert [place["id"] for place in current["locations"]] == [1]

    write_snapshot(tmp_path / "2.json", 2, 2)
    due = audit_coverage(provider, as_of=NOW + timedelta(days=3))["preset_refresh_plan"]["batches"][
        1
    ]
    assert due["status"] == "due"
    assert [place["id"] for place in due["locations"]] == [1, 2]
    deadline = NOW + timedelta(days=5)
    assert (
        audit_coverage(provider, as_of=deadline, refresh_within_days=0)["preset_refresh_plan"][
            "batches"
        ][1]["status"]
        == "due"
    )
    after = audit_coverage(provider, as_of=deadline + timedelta(seconds=1))
    assert after["preset_refresh_plan"]["batches"][1]["status"] == "expired"


def test_custom_refresh_plan_validates_files_and_includes_dated_empty_and_custom_only_places(
    tmp_path, monkeypatch
):
    catalog = tmp_path / "places.sqlite3"
    make_catalog(catalog)
    monkeypatch.setattr(locations, "CATALOG_PATH", catalog)
    provider = OverpassProvider()
    provider.snapshot = tmp_path / "no-legacy.json"
    provider.snapshot_dir = tmp_path / "preset"
    provider.snapshot_dir.mkdir()
    provider.custom_snapshot_dir = tmp_path / "custom"
    provider.custom_snapshot_dir.mkdir()
    write_snapshot(provider.snapshot_dir / "1.json", 1, 2)
    write_snapshot(provider.custom_snapshot_dir / "2.json", 2, 6, custom=True, empty=True)
    write_snapshot(provider.custom_snapshot_dir / "3.json", 3, 8, custom=True)
    write_snapshot(provider.custom_snapshot_dir / "4.json", 4, 2)  # Preset fingerprint.
    write_snapshot(provider.custom_snapshot_dir / "5.json", 5, -1, custom=True)
    (provider.custom_snapshot_dir / "9001.json").write_text("unknown", encoding="utf-8")

    report = audit_coverage(provider, as_of=NOW)
    assert report["summary"]["places_with_snapshot_files"] == 1
    plan = report["custom_refresh_plan"]
    assert plan["lookahead_days"] == 2
    assert plan["unknown_snapshot_ids"] == [9001]
    assert plan["unavailable_snapshot_ids"] == [4, 5]
    expired, due = plan["batches"]
    assert expired["status"] == "expired"
    assert [place["id"] for place in expired["locations"]] == [3]
    assert due["status"] == "due"
    assert due["provider_url"] == EXTRACT_URL
    assert due["rankable_until"] == (NOW + timedelta(days=1)).isoformat()
    assert due["locations"] == [{"id": 2, "name": "Other Town", "region": "Region A"}]
