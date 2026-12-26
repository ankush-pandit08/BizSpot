import asyncio
from collections import Counter
from datetime import UTC, datetime

import httpx

from bizspot.locations import (
    catalog_areas,
    evidence_bounds,
    exact_location,
    get_location,
    prompt_location_match,
    search_locations,
)
from bizspot.main import app, evidence_provider
from bizspot.provider import OverpassProvider, OverpassResponse, build_query


def test_catalog_search_spans_india_and_keeps_stable_place_ids():
    cities = ("Mumbai", "Pune", "Bengaluru", "Kochi", "Aizawl", "Port Blair", "Leh")
    found = [search_locations(name)[0] for name in cities]
    assert len({place.id for place in found}) == len(cities)
    assert len({place.region for place in found}) >= 5
    assert found[0].id == 1275339
    assert exact_location("Pune").id == 1259229


def test_search_finds_small_localities_and_preserves_district_and_place_id():
    khonoma = search_locations("Khonoma, Kohima district")[0]
    assert khonoma.id == 1266669
    assert khonoma.region == "Nagaland"
    assert khonoma.district
    assert get_location(khonoma.id) == khonoma
    hampi = search_locations("Hampi, Vijayanagar")[0]
    assert hampi.id == 1270448
    assert hampi.region == "Karnataka"


def test_named_places_remain_ambiguous_until_location_context_is_specific():
    assert exact_location("Kalyan") is None
    assert exact_location("Kalyan, Thane").id == 1268295
    results = search_locations("Rampur, Shimla")
    assert len([place for place in results if place.name == "Rampur"]) > 1
    assert all(place.district == "Shimla" for place in results)
    assert exact_location("Rampur, Shimla") is None


def test_osm_localities_and_qualified_geonames_aliases_resolve_to_the_right_centres():
    turbhe = exact_location("Turbhe, Navi Mumbai")
    assert turbhe.id == 107817299730
    assert turbhe.center == (73.0135373, 19.0786216)
    assert exact_location("Turbhe Village").id == 100619087714
    assert search_locations("Turbhe")[0] == turbhe
    assert get_location(turbhe.id) == turbhe
    assert exact_location("Turbhe, Goa") is None
    assert prompt_location_match("A bakery in Turbhe, Navi Mumbai")[0] == turbhe
    assert exact_location("Vashi, Navi Mumbai").id == 6698268
    assert exact_location("Koparkhairane, Thane").id == 7497853
    assert exact_location("Rabale, Navi Mumbai").id == 105501172877
    assert exact_location("Nerul") is None
    assert exact_location("Nerul, Navi Mumbai") is None
    assert {p.name for p in search_locations("Nerul, Navi Mumbai")} == {"Nerul East", "Nerul West"}
    assert exact_location("Nerul, North Goa").id == 1261500
    assert sum(row["searchable_places"] for row in catalog_areas()) == 549073


def test_national_api_uses_selected_city_even_if_no_evidence_is_available(monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    requests = []

    class UnavailableProvider:
        async def fetch(self, location):
            requests.append(location.id)

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            pune = (await client.get("/v1/locations", params={"q": "Pune Maharashtra"})).json()[0]
            assert pune["id"] == 1259229
            assert pune["district"]
            prompt = await client.post(
                "/v1/requirements", json={"text": "A cafe in Pune with rent of 30000"}
            )
            assert prompt.json()["location"]["id"] == pune["id"]
            ambiguous = await client.post(
                "/v1/requirements", json={"text": "A cafe in Kalyan with rent of 30000"}
            )
            assert ambiguous.json()["location"] is None
            qualified = await client.post(
                "/v1/requirements",
                json={"text": "A cafe in Kalyan, Maharashtra with rent of 30000"},
            )
            assert qualified.json()["location"]["id"] == 1268295
            result = await client.post(
                "/v1/analysis", json={"location_id": pune["id"], "category": "cafe"}
            )
            body = result.json()
            assert result.status_code == 200
            assert body["city"] == "Pune"
            assert body["location"]["region"] == "Maharashtra"
            assert body["status"] == "unavailable"
            assert len(body["areas"]) == 72
            assert all(cell["suitability"] is None for cell in body["areas"])
            assert body["bounds"][0] > 18 and body["bounds"][2] < 19
            mismatch = await client.post(
                "/v1/analysis",
                json={"location_id": pune["id"], "city": "Mumbai", "category": "cafe"},
            )
            assert mismatch.status_code == 422
            turbhe = (
                await client.get("/v1/locations", params={"q": "Turbhe, Navi Mumbai"})
            ).json()[0]
            assert turbhe["id"] == 107817299730
            result = await client.post(
                "/v1/analysis", json={"location_id": turbhe["id"], "category": "cafe"}
            )
            assert result.status_code == 200
            assert result.json()["location"]["center"] == turbhe["center"]
            assert result.json()["status"] == "unavailable"

    app.dependency_overrides[evidence_provider] = UnavailableProvider
    try:
        asyncio.run(check())
    finally:
        del app.dependency_overrides[evidence_provider]
    assert requests == [1259229, 107817299730]


def test_requests_are_deduplicated_per_location_without_reusing_another_location(monkeypatch):
    from bizspot import provider

    monkeypatch.delenv("BIZSPOT_DATA_MODE", raising=False)
    counts = Counter()

    async def retrieve(endpoint, query, *, profile=None):
        counts[query] += 1
        await asyncio.sleep(0)
        return OverpassResponse.model_validate(
            {
                "osm3s": {"timestamp_osm_base": datetime.now(UTC)},
                "elements": [],
            }
        )

    monkeypatch.setattr(provider, "retrieve", retrieve)
    pune = exact_location("Pune")
    mumbai = exact_location("Mumbai")

    async def check():
        service = OverpassProvider()
        first, repeated, different = await asyncio.gather(
            service.fetch(pune), service.fetch(pune), service.fetch(mumbai)
        )
        assert first == repeated
        assert different.source.geographic_bounds == evidence_bounds(mumbai)
        assert first.source.geographic_bounds == evidence_bounds(pune)
        assert (await service.fetch(pune)).source.state == "cached"

    asyncio.run(check())
    assert counts == Counter(
        {
            build_query(evidence_bounds(pune)): 1,
            build_query(evidence_bounds(mumbai)): 1,
        }
    )
