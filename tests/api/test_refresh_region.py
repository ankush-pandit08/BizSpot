import hashlib
import json
import sys
from datetime import UTC, datetime, timedelta

import pytest

from bizspot import import_extract as importer
from bizspot.locations import KALYAN_ID, get_location
from bizspot.models import BusinessProfile
from bizspot.provider import EXTRACT_URL, OverpassProvider
from bizspot.refresh_region import covers_window, main, read_boundary, refresh_region
from bizspot.scoring import score


def _box(west, south, east, north):
    return [(west, south), (east, south), (east, north), (west, north), (west, south)]


def test_boundary_requires_the_entire_window_and_accounts_for_holes():
    diamond = [(0, 3), (3, 0), (6, 3), (3, 6), (0, 3)]
    window = (2, 2, 4, 4)
    assert covers_window([[diamond]], window)
    assert not covers_window([[diamond, _box(2.5, 2.5, 3, 3)]], window)
    assert not covers_window([[diamond]], (1, 1, 4, 4))
    geojson = {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [diamond]}}
    assert read_boundary(json.dumps(geojson).encode()) == [[diamond]]


@pytest.fixture
def regional_source(tmp_path):
    osmium = pytest.importorskip("osmium")
    source = tmp_path / "test.osm.pbf"
    timestamp = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    header = osmium.io.Header()
    header.set("osmosis_replication_timestamp", timestamp)
    with osmium.SimpleWriter(source, header=header) as writer:
        for id_, tags in [
            (1, {"amenity": "cafe"}),
            (2, {"amenity": "college"}),
            (3, {"shop": "bakery"}),
        ]:
            writer.add_node(
                osmium.osm.mutable.Node(id=id_, location=(73.13367, 19.240625), tags=tags)
            )
    checksum = tmp_path / "test.pbf.sha256"
    checksum.write_text(hashlib.sha256(source.read_bytes()).hexdigest(), encoding="ascii")
    boundary = tmp_path / "boundary.geojson"
    boundary.write_text(
        json.dumps({"type": "Polygon", "coordinates": [_box(73, 19, 74, 20)]}),
        encoding="utf-8",
    )
    return source, checksum, boundary


def test_refresh_builds_both_snapshot_types_in_one_scan_and_compares_with_baseline(
    regional_source, tmp_path, monkeypatch
):
    source, checksum, boundary = regional_source
    baseline = tmp_path / "baseline"
    baseline.mkdir()
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_DIR", str(baseline))
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_PATH", str(baseline / "absent.json"))
    original = importer._read_extract
    scans = []

    def read(*args, **kwargs):
        scans.append(kwargs["custom"])
        return original(*args, **kwargs)

    monkeypatch.setattr(importer, "_read_extract", read)
    candidate = tmp_path / "candidate"
    refresh_region(source, checksum, boundary, candidate, [KALYAN_ID, KALYAN_ID], EXTRACT_URL)
    assert scans == [True]
    assert list(baseline.iterdir()) == []
    assert (candidate / "NOTICE.md").is_file()
    report = json.loads((candidate / "comparison.json").read_bytes())
    assert report["extract_checksum"]["algorithm"] == "sha256"
    assert report["boundary_sha256"] == hashlib.sha256(boundary.read_bytes()).hexdigest()
    assert report["rankable_until"] > report["dataset_timestamp"]
    (row,) = report["locations"]
    assert row["location"]["id"] == KALYAN_ID
    assert row["previous_mapped_records"] is None
    assert row["candidate_mapped_records"] == 2
    cafe = row["categories"]["cafe"]
    assert cafe["before"]["status"] == "unavailable"
    assert cafe["after"]["status"] == "complete"
    assert cafe["ranked_cell_change"] > 0
    preset = json.loads((candidate / "snapshots" / row["preset_snapshot"]).read_bytes())
    custom = json.loads((candidate / "custom-snapshots" / row["custom_snapshot"]).read_bytes())
    assert {row["id"] for row in preset["payload"]["elements"]} == {1, 2}
    assert {row["id"] for row in custom["payload"]["elements"]} == {1, 2, 3}
    with pytest.raises(FileExistsError):
        refresh_region(source, checksum, boundary, candidate, [KALYAN_ID], EXTRACT_URL)


def test_renewal_keeps_bundle_membership_and_rejects_unchanged_dates(
    regional_source, tmp_path, monkeypatch, capsys
):
    source, checksum, boundary = regional_source
    custom_only = 1269810  # Igatpuri
    preset_only = 1259229  # Pune
    boundary.write_text(
        json.dumps({"type": "Polygon", "coordinates": [_box(72, 18, 75, 21)]}),
        encoding="utf-8",
    )
    unrelated_region = 1275004
    old = (datetime.now(UTC) - timedelta(days=1)).isoformat()

    def batch(location_ids, source_url=EXTRACT_URL):
        return {
            "provider_url": source_url,
            "dataset_timestamp": old,
            "locations": [{"id": id_} for id_ in location_ids],
        }

    audit = tmp_path / "coverage-audit.json"
    audit.write_text(
        json.dumps(
            {
                "unknown_snapshot_ids": [],
                "preset_refresh_plan": {
                    "unavailable_snapshot_ids": [],
                    "batches": [
                        batch([KALYAN_ID, preset_only]),
                        batch(
                            [unrelated_region],
                            "https://download.geofabrik.de/asia/india/eastern-zone.html",
                        ),
                    ],
                },
                "custom_refresh_plan": {
                    "unavailable_snapshot_ids": [],
                    "unknown_snapshot_ids": [],
                    "batches": [batch([KALYAN_ID, custom_only])],
                },
            }
        ),
        encoding="utf-8",
    )

    def renew(destination, audit_path):
        monkeypatch.setattr(
            sys,
            "argv",
            [
                "refresh_region",
                str(source),
                str(checksum),
                str(boundary),
                str(destination),
                "--source-url",
                EXTRACT_URL,
                "--renew-from-audit",
                str(audit_path),
            ],
        )
        main()

    candidate = tmp_path / "renewed"
    renew(candidate, audit)
    report = json.loads((candidate / "comparison.json").read_bytes())
    assert [row["location"]["id"] for row in report["locations"]] == [KALYAN_ID, preset_only]
    assert report["locations"][1]["custom_snapshot"] is None
    assert not (candidate / "custom-snapshots" / f"{preset_only}.json").exists()
    assert [row["location"]["id"] for row in report["custom_only_locations"]] == [custom_only]
    assert not (candidate / "snapshots" / f"{custom_only}.json").exists()
    assert (candidate / "custom-snapshots" / f"{custom_only}.json").is_file()
    assert report["custom_only_locations"][0]["mapped_records"] == 0

    same_date_audit = tmp_path / "same-date-audit.json"
    same_date_audit.write_text(
        audit.read_text(encoding="utf-8").replace(old, report["dataset_timestamp"]),
        encoding="utf-8",
    )
    unchanged = tmp_path / "unchanged"
    with pytest.raises(SystemExit, match="2"):
        renew(unchanged, same_date_audit)
    assert "Renewal needs map data newer than" in capsys.readouterr().err
    assert not unchanged.exists()
    assert not list(tmp_path.glob(".refresh-*"))


def test_refresh_refuses_wrong_checksum_and_uncovered_places(regional_source, tmp_path):
    source, checksum, boundary = regional_source
    destination = tmp_path / "candidate"
    checksum.write_text("0" * 32, encoding="ascii")
    with pytest.raises(ValueError, match="checksum mismatch"):
        refresh_region(source, checksum, boundary, destination, [KALYAN_ID], EXTRACT_URL)
    with pytest.raises(ValueError, match="outside extract boundary"):
        refresh_region(source, checksum, boundary, destination, [1275004], EXTRACT_URL)
    assert not destination.exists()


def test_refresh_cleans_staging_if_second_snapshot_type_fails(
    regional_source, tmp_path, monkeypatch
):
    source, checksum, boundary = regional_source
    destination = tmp_path / "candidate"
    original = importer._write_batch

    def fail_custom(*args, custom, **kwargs):
        if custom:
            raise ValueError("fixture custom write failure")
        original(*args, custom=custom, **kwargs)

    monkeypatch.setattr(importer, "_write_batch", fail_custom)
    with pytest.raises(ValueError, match="custom write failure"):
        refresh_region(source, checksum, boundary, destination, [KALYAN_ID], EXTRACT_URL)
    assert not destination.exists()
    assert not list(tmp_path.glob(".refresh-*"))


def test_verified_empty_window_preserves_dated_data_without_rankings(regional_source, tmp_path):
    source, checksum, boundary = regional_source
    empty_id = 1269810
    empty_place = get_location(empty_id)
    assert empty_place
    destination = tmp_path / "candidate"
    refresh_region(source, checksum, boundary, destination, [empty_id], EXTRACT_URL)
    report = json.loads((destination / "comparison.json").read_bytes())
    (candidate,) = report["locations"]
    assert candidate["candidate_mapped_records"] == 0
    assert candidate["preset_snapshot"] == candidate["custom_snapshot"] == f"{empty_id}.json"
    assert candidate["categories"]["cafe"]["after"]["status"] == "limited"

    provider = OverpassProvider()
    provider.snapshot_dir = destination / "snapshots"
    provider.custom_snapshot_dir = destination / "custom-snapshots"
    profile = BusinessProfile.model_validate(
        {
            "name": "Bakery",
            "competitor_tags": [{"key": "shop", "value": "bakery"}],
            "customer_places": ["school"],
        }
    )
    for category, business in (("cafe", None), ("custom", profile)):
        dataset = provider.read_snapshot(empty_place, business)
        assert dataset is not None and dataset.source.sample_size == 0
        assert dataset.source.provider_url == EXTRACT_URL
        result = score(category, dataset, empty_place, business_profile=business)
        assert result.status == "limited"
        assert all(area.suitability is None for area in result.areas)
        assert all("no mapped places" in area.reason for area in result.areas)
