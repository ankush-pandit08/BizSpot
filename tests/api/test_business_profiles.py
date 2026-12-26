import asyncio
from datetime import UTC, datetime

import httpx
import pytest

from bizspot import main
from bizspot.capture import capture
from bizspot.locations import get_location
from bizspot.provider import OverpassProvider, OverpassResponse, Snapshot

PUNE = 1259229
PROFILE = {
    "name": "Bakery",
    "competitor_tags": [{"key": "shop", "value": "bakery"}],
    "customer_places": ["market"],
}


def test_custom_criteria_filter_records_and_do_not_mix_cached_queries(monkeypatch):
    queries = []
    longitude, latitude = get_location(PUNE).center
    data = OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": datetime.now(UTC)},
            "elements": [
                {
                    "type": "node",
                    "id": 1,
                    "lon": longitude,
                    "lat": latitude,
                    "tags": {"shop": "bakery", "name": "Bread Shop"},
                },
                {
                    "type": "node",
                    "id": 2,
                    "lon": longitude,
                    "lat": latitude,
                    "tags": {"amenity": "marketplace", "name": "Town Market"},
                },
                {
                    "type": "node",
                    "id": 3,
                    "lon": longitude,
                    "lat": latitude,
                    "tags": {"shop": "clothes", "name": "Clothes Shop"},
                },
            ],
        }
    )

    async def retrieve(endpoint, query, *, profile=None):
        queries.append(query)
        return data

    monkeypatch.delenv("BIZSPOT_DATA_MODE", raising=False)
    monkeypatch.setattr("bizspot.provider.retrieve", retrieve)
    monkeypatch.setattr(main, "provider", OverpassProvider())

    async def request():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
        ) as client:
            bakery = await client.post(
                "/v1/analysis", json={"location_id": PUNE, "business_profile": PROFILE}
            )
            bakery_again = await client.post(
                "/v1/analysis", json={"location_id": PUNE, "business_profile": PROFILE}
            )
            salon = await client.post(
                "/v1/analysis",
                json={
                    "location_id": PUNE,
                    "business_profile": {
                        **PROFILE,
                        "name": "Salon",
                        "competitor_tags": [{"key": "shop", "value": "hairdresser"}],
                    },
                },
            )
        return bakery, bakery_again, salon

    bakery, bakery_again, salon = asyncio.run(request())
    assert [response.status_code for response in (bakery, bakery_again, salon)] == [200] * 3
    result = bakery.json()
    assert result["category"] == "custom"
    assert result["business_profile"] == PROFILE
    assert result["status"] == "complete"
    assert {(p["name"], p["category"]) for p in result["points"]} == {
        ("Bread Shop", "custom"),
        ("Town Market", "market"),
    }
    assert salon.json()["status"] == "limited"
    assert all(area["suitability"] is None for area in salon.json()["areas"])
    assert len(queries) == 2
    assert '["shop"="bakery"]' in queries[0]
    assert '["amenity"="marketplace"]' in queries[0]
    assert '["shop"="hairdresser"]' in queries[1]


def test_custom_filters_reject_invalid_tags_and_keep_preset_snapshots_separate(
    monkeypatch, tmp_path
):
    monkeypatch.setenv("BIZSPOT_DATA_MODE", "snapshot")
    monkeypatch.setenv("BIZSPOT_CUSTOM_SNAPSHOT_DIR", str(tmp_path))
    monkeypatch.setattr(main, "provider", OverpassProvider())
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)

    async def request():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
        ) as client:
            fallback = await client.post(
                "/v1/requirements", json={"text": "Open a bakery in Pune."}
            )
            unavailable = await client.post(
                "/v1/analysis", json={"location_id": PUNE, "business_profile": PROFILE}
            )
            bad_profile = {
                **PROFILE,
                "competitor_tags": [{"key": "shop", "value": "invented_shop_tag"}],
            }
            invalid = await client.post(
                "/v1/analysis", json={"location_id": PUNE, "business_profile": bad_profile}
            )
            conflicting = await client.post(
                "/v1/analysis",
                json={"location_id": PUNE, "category": "cafe", "business_profile": PROFILE},
            )
        return fallback, unavailable, invalid, conflicting

    fallback, unavailable, invalid, conflicting = asyncio.run(request())
    assert fallback.json()["business_profile"]["name"] == "Bakery"
    assert unavailable.json()["status"] == "unavailable"
    assert unavailable.json()["points"] == []
    assert invalid.status_code == conflicting.status_code == 422


@pytest.fixture
def overpass_stub(monkeypatch):
    original_client = httpx.AsyncClient
    requests = []
    data = {"osm3s": {"timestamp_osm_base": datetime.now(UTC).isoformat()}, "elements": []}

    def reply(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(200, json=data)

    def overpass_client(**kwargs):
        return original_client(transport=httpx.MockTransport(reply), **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", overpass_client)
    return original_client, data["elements"], requests


@pytest.mark.parametrize(
    ("name", "key", "value", "customer_tag", "customer_type", "nearby"),
    [
        ("Gym", "leisure", "fitness_centre", {"office": "company"}, "office", False),
        ("Tailor", "craft", "tailor", {"amenity": "marketplace"}, "market", True),
        ("Guest house", "tourism", "guest_house", {"shop": "mall"}, "retail", False),
        (
            "Physiotherapist",
            "healthcare",
            "physiotherapist",
            {"amenity": "hospital"},
            "health",
            False,
        ),
        ("Optician", "shop", "optician", {"healthcare": "doctor"}, "health", True),
    ],
)
def test_live_custom_analysis_retains_competitor_and_customer_tags(
    monkeypatch, overpass_stub, name, key, value, customer_tag, customer_type, nearby
):
    api_client, elements, requests = overpass_stub
    longitude, latitude = get_location(PUNE).center
    for index, tags in enumerate(({key: value}, customer_tag, {"shop": "clothes"}), start=1):
        elements.append(
            {"type": "node", "id": index, "lat": latitude, "lon": longitude, "tags": tags}
        )

    monkeypatch.delenv("BIZSPOT_DATA_MODE", raising=False)
    service = OverpassProvider()
    monkeypatch.setattr(main, "provider", service)
    location = (
        {"nearby": {"latitude": latitude, "longitude": longitude, "radius_km": 1}}
        if nearby
        else {"location_id": PUNE}
    )
    fields = {
        **location,
        "business_profile": {
            "name": name,
            "competitor_tags": [{"key": key, "value": value}],
            "customer_places": [customer_type],
        },
    }

    async def request():
        async with api_client(
            transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
        ) as client:
            response = await client.post("/v1/analysis", json=fields)
            assert response.status_code == 200
            return response.json()

    result = asyncio.run(request())
    assert len(requests) == 1
    query = requests[0].url.params["data"]
    assert f'["{key}"="{value}"]' in query
    for anchor_key, anchor_value in customer_tag.items():
        assert f'["{anchor_key}"="{anchor_value}"]' in query
    assert result["source"]["state"] == "live"
    assert result["source"]["sample_size"] == 2
    assert {point["id"]: point["category"] for point in result["points"]} == {
        "node/1": "custom",
        "node/2": customer_type,
    }
    assert result["status"] == "complete"
    assert any(area["suitability"] is not None for area in result["areas"])


def test_preset_capture_keeps_its_narrow_tag_selection(overpass_stub, tmp_path):
    _, elements, _ = overpass_stub
    longitude, latitude = get_location(PUNE).center
    elements.append(
        {
            "type": "node",
            "id": 1,
            "lat": latitude,
            "lon": longitude,
            "tags": {
                "name": "Sample cafe",
                "amenity": "cafe",
                "leisure": "fitness_centre",
                "contact:phone": "unrelated test field",
            },
        }
    )
    destination = tmp_path / "preset.json"
    asyncio.run(capture(destination, PUNE))
    snapshot = Snapshot.model_validate_json(destination.read_bytes())
    assert snapshot.payload.elements[0].tags == {"name": "Sample cafe", "amenity": "cafe"}
