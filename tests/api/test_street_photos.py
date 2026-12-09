import asyncio

import httpx

from bizspot import main
from bizspot.street_photos import StreetPhotoProvider


def row(photo_id="123", **changes):
    record = {
        "id": photo_id,
        "sequenceId": "23",
        "sequenceIndex": "0",
        "lng": "77.216700",
        "lat": "28.631100",
        "status": "active",
        "visibility": "public",
        "autoImgProcessingStatus": "FINISHED",
        "imageProcUrl": "https://cdn.kartaview.org/pr:sharp/public-frame",
        "shotDate": "2021-12-22 11:19:18.000",
        "user": {"username": "Public contributor"},
    }
    return record | changes


async def request(queries):
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
    ) as client:
        return [await client.get("/v1/street-photos", params=query) for query in queries]


LOCATION = {"latitude": 28.6311, "longitude": 77.2167}


def test_returns_only_nearby_public_processed_photos_and_caches(monkeypatch):
    calls = []

    def respond(upstream):
        calls.append(upstream)
        assert upstream.url.host == "api.kartaview.org"
        assert upstream.url.params["radius"] == "500"
        assert upstream.url.params["lat"] == "28.6311"
        return httpx.Response(
            200,
            json={
                "result": {
                    "data": [
                        row("12", lat="28.632"),
                        row(),
                        row(),
                        row("34", visibility="private"),
                        row("45", autoImgProcessingStatus="PENDING"),
                        row("56", imageProcUrl="https://other.example/proc.jpg"),
                        row("67", lng="77.4"),
                    ]
                }
            },
        )

    monkeypatch.setattr(main, "photo_provider", StreetPhotoProvider(httpx.MockTransport(respond)))
    results = asyncio.run(request([LOCATION, LOCATION]))
    assert all(result.status_code == 200 for result in results)
    assert results[0].json() == results[1].json()
    result = results[0].json()
    assert result["status"] == "ready"
    assert result["radius_m"] == 500
    assert [photo["id"] for photo in result["photos"]] == ["123", "12"]
    assert result["photos"][0]["creator"] == "Public contributor"
    assert result["photos"][0]["captured_on"] == "2021-12-22"
    assert result["photos"][0]["source_url"] == "https://kartaview.org/details/23/0"
    assert len(calls) == 1


def test_distinguishes_empty_photos_from_provider_failure_and_rejects_bad_coordinates(monkeypatch):
    seen = []

    def respond(upstream):
        seen.append(upstream)
        if upstream.url.params["lat"] == "28.0":
            return httpx.Response(503)
        return httpx.Response(200, json={"result": {"data": []}})

    monkeypatch.setattr(main, "photo_provider", StreetPhotoProvider(httpx.MockTransport(respond)))
    empty, unavailable, bad = asyncio.run(
        request(
            [
                LOCATION,
                LOCATION | {"latitude": 28},
                LOCATION | {"latitude": 91},
            ]
        )
    )
    assert empty.json()["status"] == "empty"
    assert unavailable.json()["status"] == "unavailable"
    assert bad.status_code == 422
    assert len(seen) == 2
