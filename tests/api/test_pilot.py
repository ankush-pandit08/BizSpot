import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot.main import app, evidence_provider
from bizspot.models import Poi
from bizspot.provider import DEFAULT_ENDPOINT, RANKABLE_AGE, Dataset, OverpassResponse, normalize
from bizspot.requirements import extract_requirements
from bizspot.scoring import score

CENTRE = (73.13367, 19.240625)


def point(index: int, category: str) -> Poi:
    return Poi(
        id=f"node/{index}",
        name=f"Synthetic test place {index}",
        category=category,
        coordinates=CENTRE,
        source_url=f"https://www.openstreetmap.org/node/{index}",
    )


def dataset(*points: Poi, age: int = 0) -> Dataset:
    now = datetime.now(UTC)
    payload = OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": now - timedelta(days=age)},
            "elements": [],
        }
    )
    validated = normalize(payload, now, DEFAULT_ENDPOINT, "live")
    return Dataset(list(points), validated.source)


def test_extracts_inr_and_optional_preferences():
    result = extract_requirements(
        "A café in Kalyan, Maharashtra with investment of ₹8 lakh and monthly rent budget of ₹30,000. "
        "Target customers are students. Need 650 sq ft with parking and step-free access."
    )
    assert result.city == "Kalyan"
    assert result.category == "cafe"
    assert result.investment_inr == 800_000
    assert result.monthly_rent_inr == 30_000
    assert result.target_customers == "students"
    assert result.property_sqft == 650
    assert result.parking_required is True
    assert result.accessibility == "step-free access"


def test_does_not_guess_unsupported_or_ambiguous_requirements():
    result = extract_requirements("A pharmacy or a café in a different city, 700 sq ft.")
    assert result.city is None
    assert result.category is None
    assert result.monthly_rent_inr is None


def test_scoring_is_repeatable_and_additional_anchors_raise_demand():
    sparse = dataset(point(1, "campus"), point(3, "cafe"), point(4, "transport"))
    dense = Dataset([*sparse.points, point(2, "office")], sparse.source)
    lower = score("cafe", sparse)
    higher = score("cafe", dense)
    assert higher == score("cafe", dense)
    assert len(higher.areas) == 72
    assert higher.areas[0].suitability > lower.areas[0].suitability
    assert higher.areas[0].coverage == 90
    assert higher.areas[0].factors[-1].value is None
    assert score("pharmacy", dense).status == "limited"


def test_withholds_ranking_for_provider_failure_and_stale_evidence():
    unavailable = score("cafe", None)
    assert unavailable.status == "unavailable" and unavailable.ranking_limit is None
    assert all(
        area.suitability is None and area.competitor_count is None for area in unavailable.areas
    )
    dated = dataset(point(1, "campus"), point(2, "cafe"), age=10)
    stale = score("cafe", dated)
    assert stale.status == "limited"
    assert stale.ranking_limit == "stale_evidence"
    assert all(area.suitability is None for area in stale.areas)
    at_cutoff = score("cafe", dated, as_of=dated.source.dataset_timestamp + RANKABLE_AGE)
    assert at_cutoff.status == "complete" and at_cutoff.ranking_limit is None

    empty = score("cafe", dataset())
    assert empty.status == "limited" and empty.ranking_limit == "empty_sample"
    old_empty = score("cafe", dataset(age=10))
    assert old_empty.ranking_limit == "stale_evidence"


def test_zero_local_competitors_does_not_increase_score_even_when_mapped_elsewhere():
    cafe = point(2, "cafe").model_copy(update={"coordinates": (73.163, 19.254)})
    output = score("cafe", dataset(point(1, "campus"), cafe, point(3, "transport")))
    assert output.status == "limited" and output.ranking_limit == "insufficient_evidence"
    assert all(area.suitability is None for area in output.areas)
    local = next(area for area in output.areas if area.anchor_count and area.competitor_count == 0)
    assert next(factor for factor in local.factors if factor.key == "competition").value is None
    assert "similar businesses" in local.reason.lower()
    assert local.landmark == "Synthetic test place 1"


def test_provider_deduplicates_ids_and_nearby_named_places():
    now = datetime.now(UTC)
    common = {"tags": {"amenity": "cafe", "name": "Synthetic test café"}}
    payload = OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": now},
            "elements": [
                {"type": "node", "id": 1, "lat": CENTRE[1], "lon": CENTRE[0], **common},
                {"type": "node", "id": 1, "lat": CENTRE[1], "lon": CENTRE[0], **common},
                {"type": "way", "id": 2, "center": {"lat": CENTRE[1], "lon": CENTRE[0]}, **common},
            ],
        }
    )
    evidence = normalize(payload, now, DEFAULT_ENDPOINT, "live")
    assert [record.id for record in evidence.points] == ["node/1"]
    assert evidence.source.sample_size == 1


def test_api_validates_requests_and_returns_partial_results(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    class UnavailableProvider:
        async def fetch(self, location) -> None:
            return None

    async def request_pilot() -> None:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            assert (await client.get("/health")).json() == {"status": "ok"}
            assert (await client.get("/openapi.json")).status_code == 200
            extraction = await client.post(
                "/v1/requirements", json={"text": "a grocery store in Kalyan"}
            )
            assert extraction.json()["requirements"]["category"] == "grocery"
            oversized = await client.post("/v1/requirements", json={"text": "x" * 10_000})
            assert oversized.status_code in {413, 422}
            invalid = await client.post(
                "/v1/analysis", json={"category": "cafe", "city": "Paris, France"}
            )
            assert invalid.status_code == 422
            response = await client.post(
                "/v1/analysis", json={"category": "cafe", "city": "Kalyan, Maharashtra"}
            )
            assert response.status_code == 200
            assert response.json()["status"] == "unavailable"

    app.dependency_overrides[evidence_provider] = UnavailableProvider
    try:
        asyncio.run(request_pilot())
    finally:
        del app.dependency_overrides[evidence_provider]


@pytest.mark.parametrize("hash_matches", [True, False])
def test_snapshot_mode_validates_query_identity_and_labels_source(
    tmp_path, monkeypatch, hash_matches
):
    from bizspot.provider import QUERY_SHA256, OverpassProvider, Snapshot

    snapshot_file = tmp_path / "pilot.json"
    now = datetime.now(UTC)
    payload = OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": now},
            "elements": [
                {
                    "type": "node",
                    "id": 1,
                    "lat": CENTRE[1],
                    "lon": CENTRE[0],
                    "tags": {"amenity": "college"},
                }
            ],
        }
    )
    snapshot_file.write_text(
        Snapshot(
            retrieved_at=now,
            provider_url=DEFAULT_ENDPOINT,
            payload=payload,
            query_sha256=QUERY_SHA256 if hash_matches else "unrelated",
        ).model_dump_json(),
        encoding="utf-8",
    )
    monkeypatch.setenv("BIZSPOT_DATA_MODE", "snapshot")
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_PATH", str(snapshot_file))

    async def read_twice():
        provider = OverpassProvider()
        return await provider.fetch(), await provider.fetch()

    first, second = asyncio.run(read_twice())
    if hash_matches:
        assert first and first.source.state == "snapshot"
        assert first == second
    else:
        assert first is second is None
