import asyncio
import hashlib
from datetime import UTC, datetime

import httpx
import pytest

from bizspot.locations import evidence_bounds, get_location
from bizspot.main import app, evidence_provider
from bizspot.models import NearbySearch
from bizspot.nearby import (
    EVIDENCE_RADIUS_METRES,
    bounds_around,
    covers_bounds,
    distance_metres,
    in_india,
    nearby_bounds,
)
from bizspot.provider import (
    Dataset,
    OverpassProvider,
    OverpassResponse,
    Snapshot,
    build_query,
    normalize,
)
from bizspot.scoring import score

PUNE = {"latitude": 18.51957, "longitude": 73.85535}


def _payload(search):
    return OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": datetime.now(UTC)},
            "elements": [
                {
                    "type": "node",
                    "id": index,
                    "lat": search.latitude,
                    "lon": search.longitude,
                    "tags": {"amenity": amenity, "name": amenity},
                }
                for index, amenity in enumerate(("college", "cafe"), start=1)
            ],
        }
    )


def test_nearby_ranks_only_centres_in_radius_and_keeps_evidence_gate():
    search = NearbySearch(**PUNE, radius_km=1)
    dataset = normalize(
        _payload(search), datetime.now(UTC), None, "live", nearby_bounds(search, evidence=True)
    )
    result = score("cafe", dataset, search=search)
    assert 0 < len(result.areas) < 72
    assert result.nearby_radius_km == 1
    assert result.location.center == search.center
    assert result.status == "complete"
    assert any(area.suitability is not None for area in result.areas)
    for area in result.areas:
        metres = distance_metres(search.center, area.center)
        assert metres <= 1_000
        assert area.distance_m == round(metres)
    assert score("pharmacy", dataset, search=search).status == "limited"
    small_window = dataset.source.model_copy(
        update={"geographic_bounds": bounds_around(search.center, 200), "state": "snapshot"}
    )
    incomplete = score("cafe", Dataset(dataset.points, small_window), search=search)
    assert incomplete.status == "limited" and incomplete.ranking_limit == "incomplete_coverage"
    assert incomplete.partial_coverage
    assert all(area.suitability is None for area in incomplete.areas)
    unavailable = score("cafe", None, search=search)
    assert unavailable.status == "unavailable"
    assert all(area.suitability is None for area in unavailable.areas)


def test_nearby_snapshot_scores_only_fully_covered_cells(tmp_path, monkeypatch):
    monkeypatch.setenv("BIZSPOT_DATA_MODE", "snapshot")
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_DIR", str(tmp_path))
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_PATH", str(tmp_path / "missing.json"))
    place = get_location(1259229)
    lon, lat = place.center
    small = NearbySearch(latitude=lat, longitude=lon, radius_km=1)
    payload = _payload(small)
    edge = (lon + 0.037, lat + 0.0056)
    for index, (x, y) in enumerate(((lon, lat + 0.01685), edge), start=1):
        sample = _payload(small.model_copy(update={"longitude": x, "latitude": y}))
        payload.elements.extend(
            point.model_copy(update={"id": point.id + index * 2}) for point in sample.elements
        )
    snapshot = Snapshot(
        retrieved_at=datetime.now(UTC),
        query_sha256=hashlib.sha256(build_query(evidence_bounds(place)).encode()).hexdigest(),
        payload=payload,
    )
    (tmp_path / f"{place.id}.json").write_text(snapshot.model_dump_json(), encoding="utf-8")

    async def check():
        provider = OverpassProvider()
        included = await provider.fetch_nearby(small)
        assert included and included.source.state == "snapshot"
        assert included.source.geographic_bounds == nearby_bounds(small, evidence=True)
        assert included.source.sample_size == 2
        assert not score("cafe", included, search=small).partial_coverage

        large = small.model_copy(update={"radius_km": 5})
        partial = await provider.fetch_nearby(large)
        assert partial is not None
        assert partial.source.geographic_bounds == evidence_bounds(place)
        assert partial.source.sample_size == 6
        result = score("cafe", partial, search=large)
        assert result.partial_coverage and result.status == "complete"
        assert result.nearby_radius_km == 5
        outside = [
            area
            for area in result.areas
            if not covers_bounds(
                partial.source.geographic_bounds, bounds_around(area.center, EVIDENCE_RADIUS_METRES)
            )
        ]
        assert outside and any(
            distance_metres(area.center, edge) <= EVIDENCE_RADIUS_METRES for area in outside
        )
        for area in outside:
            assert area.suitability is None
            assert area.anchor_count is None and area.competitor_count is None
            assert "Saved map data does not fully cover" in area.reason
        assert await provider.fetch_nearby(small.model_copy(update={"longitude": lon + 1})) is None

    asyncio.run(check())


@pytest.mark.parametrize(
    "update",
    [
        {"nearby": {"latitude": 23.8103, "longitude": 90.4125}},
        {"nearby": {**PUNE, "radius_km": 6}},
        {"nearby": {**PUNE, "latitude": 100}},
        {"nearby": {**PUNE, "accuracy_m": 4000}},
        {"nearby": PUNE, "location_id": 1259229},
    ],
)
def test_nearby_request_rejects_invalid_locations_before_querying_evidence(update):
    class NeverQuery:
        async def fetch_nearby(self, search):
            pytest.fail("Invalid location reached the evidence provider")

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            response = await client.post("/v1/analysis", json={"category": "cafe", **update})
        assert response.status_code == 422

    app.dependency_overrides[evidence_provider] = NeverQuery
    try:
        asyncio.run(check())
    finally:
        del app.dependency_overrides[evidence_provider]


def test_nearby_api_accepts_indian_islands_and_keeps_missing_evidence_unranked():
    assert in_india((92.7265, 11.6234))
    assert in_india((77.5806, 34.1526))

    class Unavailable:
        async def fetch_nearby(self, search):
            assert search.radius_km == 3

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            response = await client.post("/v1/analysis", json={"category": "cafe", "nearby": PUNE})
        assert response.status_code == 200
        result = response.json()
        assert result["location"]["id"] is None
        assert result["nearby_radius_km"] == 3
        assert result["status"] == "unavailable"
        assert all(area["suitability"] is None for area in result["areas"])

    app.dependency_overrides[evidence_provider] = Unavailable
    try:
        asyncio.run(check())
    finally:
        del app.dependency_overrides[evidence_provider]
