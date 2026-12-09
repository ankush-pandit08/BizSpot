import asyncio
from datetime import UTC, datetime

import httpx

from bizspot import main
from bizspot.locations import get_location
from bizspot.provider import OverpassProvider, OverpassResponse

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

    async def retrieve(endpoint, query):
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
    monkeypatch.delenv("GROQ_API_KEY", raising=False)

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
