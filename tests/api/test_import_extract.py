import asyncio
import json
from datetime import UTC, datetime, timedelta

import pytest

from bizspot import import_extract as importer
from bizspot.locations import KALYAN_ID, get_location, kalyan
from bizspot.models import BusinessProfile, NearbySearch
from bizspot.provider import EXTRACT_URL, OverpassProvider
from bizspot.scoring import score

PUNE_ID = 1259229
IGATPURI_ID = 1269810


@pytest.fixture
def extract(tmp_path):
    osmium = pytest.importorskip("osmium")
    source = tmp_path / "test.osm.pbf"
    pune = get_location(PUNE_ID)
    assert pune
    with osmium.SimpleWriter(source) as writer:
        for id_, center, tags in [
            (1, (73.13367, 19.240625), {"amenity": "cafe", "name": "Fixture café"}),
            (2, (73.1338, 19.2407), {}),
            (3, (73.1339, 19.2408), {}),
            (4, pune.center, {"amenity": "pharmacy"}),
            (5, pune.center, {"amenity": "clinic"}),
            (6, (77.59, 12.97), {"amenity": "cafe"}),
            (7, pune.center, {"shop": "bakery"}),
            (8, pune.center, {"amenity": "marketplace"}),
        ]:
            writer.add_node(osmium.osm.mutable.Node(id=id_, location=center, tags=tags))
        writer.add_way(osmium.osm.mutable.Way(id=7, nodes=[2, 3], tags={"amenity": "college"}))
        writer.add_way(osmium.osm.mutable.Way(id=8, nodes=[2, 900], tags={"amenity": "school"}))
    return source


def test_batch_reports_each_category_and_writes_snapshots_the_provider_can_read(
    extract, tmp_path, monkeypatch
):
    timestamp = datetime.now(UTC).isoformat()
    destination = tmp_path / "refresh"
    importer.import_batch(
        extract, destination, [KALYAN_ID, PUNE_ID, IGATPURI_ID, PUNE_ID], source_timestamp=timestamp
    )
    report = json.loads((destination / "coverage.json").read_text(encoding="utf-8"))
    assert report["provider_url"] == EXTRACT_URL
    assert report["dataset_timestamp"] == timestamp
    assert [row["location"]["id"] for row in report["locations"]] == [
        KALYAN_ID,
        PUNE_ID,
        IGATPURI_ID,
    ]
    first, second, empty = report["locations"]
    assert first["mapped_records"] == second["mapped_records"] == 2
    assert first["categories"]["cafe"]["ranked_cells"] > 0
    assert first["categories"]["grocery"]["status"] == "limited"
    assert first["categories"]["grocery"]["ranked_cells"] == 0
    assert second["categories"]["pharmacy"]["status"] == "complete"
    assert empty["mapped_records"] == 0
    assert empty["snapshot"] is None
    assert empty["categories"]["cafe"]["status"] == "unavailable"
    assert not (destination / f"{IGATPURI_ID}.json").exists()

    monkeypatch.setenv("BIZSPOT_SNAPSHOT_DIR", str(destination))
    monkeypatch.setenv("BIZSPOT_DATA_MODE", "snapshot")
    dataset = asyncio.run(OverpassProvider().fetch(kalyan()))
    assert dataset and dataset.source.state == "snapshot"
    assert [point.id for point in dataset.points] == ["node/1", "way/7"]
    analysis = score("cafe", dataset, kalyan())
    assert first["categories"]["cafe"]["ranked_cells"] == sum(
        area.suitability is not None for area in analysis.areas
    )

    single = tmp_path / "kalyan.json"
    importer.import_extract(extract, single, source_timestamp=timestamp)
    standalone = json.loads(single.read_bytes())
    batched = json.loads((destination / first["snapshot"]).read_bytes())
    assert standalone["payload"] == batched["payload"]
    assert standalone["query_sha256"] == batched["query_sha256"]


def test_batch_audits_stale_but_loadable_evidence_without_ranking(extract, tmp_path):
    timestamp = (datetime.now(UTC) - timedelta(days=8)).isoformat()
    destination = tmp_path / "stale"
    importer.import_batch(extract, destination, [KALYAN_ID], source_timestamp=timestamp)
    report = json.loads((destination / "coverage.json").read_text(encoding="utf-8"))
    row = report["locations"][0]
    assert row["mapped_records"] == 2
    assert (destination / row["snapshot"]).is_file()
    assert row["categories"]["cafe"]["status"] == "limited"
    assert row["categories"]["cafe"]["ranked_cells"] == 0


def test_batch_leaves_existing_output_untouched_and_does_not_publish_invalid_import(
    extract, tmp_path, monkeypatch
):
    timestamp = datetime.now(UTC).isoformat()
    existing = tmp_path / "existing"
    existing.mkdir()
    original = existing / f"{KALYAN_ID}.json"
    original.write_bytes(b"previous snapshot")
    with pytest.raises(FileExistsError):
        importer.import_batch(extract, existing, [KALYAN_ID], source_timestamp=timestamp)
    assert original.read_bytes() == b"previous snapshot"

    reference = tmp_path / "reference"
    importer.import_batch(extract, reference, [PUNE_ID, KALYAN_ID], source_timestamp=timestamp)
    smaller_size = (reference / f"{PUNE_ID}.json").stat().st_size
    assert smaller_size < (reference / f"{KALYAN_ID}.json").stat().st_size
    destination = tmp_path / "invalid"
    monkeypatch.setattr(importer, "MAX_BYTES", smaller_size)
    with pytest.raises(ValueError, match="evidence byte limit"):
        importer.import_batch(
            extract, destination, [PUNE_ID, KALYAN_ID], source_timestamp=timestamp
        )
    assert not destination.exists()
    assert not list(tmp_path.glob(".invalid.*.staging"))


def test_custom_batch_can_replay_a_new_business_from_bundled_tags(extract, tmp_path, monkeypatch):
    destination = tmp_path / "custom"
    importer.import_batch(
        extract,
        destination,
        [PUNE_ID],
        source_timestamp=datetime.now(UTC).isoformat(),
        custom=True,
    )
    monkeypatch.setenv("BIZSPOT_CUSTOM_SNAPSHOT_DIR", str(destination))
    monkeypatch.setenv("BIZSPOT_DATA_MODE", "snapshot")
    profile = BusinessProfile.model_validate(
        {
            "name": "Bakery",
            "competitor_tags": [{"key": "shop", "value": "bakery"}],
            "customer_places": ["market"],
        }
    )
    pune = get_location(PUNE_ID)
    provider = OverpassProvider()
    dataset = asyncio.run(provider.fetch(pune, profile=profile))
    assert dataset and dataset.source.state == "snapshot"
    assert {point.category for point in dataset.points} == {"custom", "market"}
    result = score("custom", dataset, pune, business_profile=profile)
    assert result.status == "complete"

    longitude, latitude = pune.center
    nearby = NearbySearch(longitude=longitude, latitude=latitude, radius_km=1)
    nearby_dataset = asyncio.run(provider.fetch_nearby(nearby, profile=profile))
    assert nearby_dataset and nearby_dataset.source.state == "snapshot"
    nearby_result = score("custom", nearby_dataset, search=nearby, business_profile=profile)
    assert nearby_result.status == "complete"
    assert nearby_result.nearby_radius_km == 1
