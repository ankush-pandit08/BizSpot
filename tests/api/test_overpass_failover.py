import asyncio
import hashlib
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot import provider
from bizspot.business_profiles import local_business_profile
from bizspot.locations import evidence_bounds, get_location
from bizspot.models import NearbySearch
from bizspot.scoring import score

PRIMARY = provider.DEFAULT_ENDPOINT
BACKUP = "https://ovp.dresel.systems/api-as/interpreter"


@pytest.fixture
def overpass(monkeypatch, tmp_path):
    monkeypatch.setenv("BIZSPOT_OVERPASS_URL", PRIMARY)
    monkeypatch.setenv("BIZSPOT_OVERPASS_FALLBACK_URL", BACKUP)
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_DIR", str(tmp_path))
    monkeypatch.setenv("BIZSPOT_CUSTOM_SNAPSHOT_DIR", str(tmp_path))
    monkeypatch.setenv("BIZSPOT_SNAPSHOT_PATH", str(tmp_path / "kalyan.json"))
    monkeypatch.delenv("BIZSPOT_DATA_MODE", raising=False)
    place = get_location(1259229)
    lon, lat = place.center
    date = datetime.now(UTC)
    replies = {
        "osm3s": {"timestamp_osm_base": date.isoformat()},
        "elements": [
            {
                "type": "node",
                "id": index,
                "lat": lat,
                "lon": lon,
                "tags": tags,
            }
            for index, tags in enumerate(
                [
                    {"leisure": "fitness_centre"},
                    {"office": "company"},
                    {"amenity": "cafe"},
                ],
                start=1,
            )
        ],
    }
    return place, date, replies


def mock_endpoints(monkeypatch, respond):
    original_client = httpx.AsyncClient
    calls = []

    def reply(request):
        calls.append((str(request.url.copy_with(query=None)), request.url.params["data"]))
        return respond(request.url.host)

    def client(**kwargs):
        return original_client(transport=httpx.MockTransport(reply), **kwargs)

    monkeypatch.setattr(httpx, "AsyncClient", client)
    return calls


@pytest.mark.parametrize("error", ["html", "http", "incomplete", "timeout"])
def test_custom_nearby_uses_dated_backup_evidence_after_primary_fails(monkeypatch, overpass, error):
    place, date, payload = overpass

    def respond(host):
        if host != "overpass.private.coffee":
            return httpx.Response(200, json=payload)
        if error == "html":
            return httpx.Response(
                200,
                headers={"Content-Type": "text/html"},
                text="<p>Overpass runtime error</p>",
            )
        if error == "http":
            return httpx.Response(503)
        assert error == "incomplete"
        return httpx.Response(200, json={**payload, "remark": "Partial response"})

    calls = mock_endpoints(monkeypatch, respond)
    if error == "timeout":
        original = provider.retrieve
        monkeypatch.setattr(provider, "FALLBACK_RESERVED_TIME", provider.LIVE_REQUEST_TIMEOUT)

        async def delay_primary(endpoint, query, *, profile=None):
            if endpoint == PRIMARY:
                calls.append((endpoint, query))
                await asyncio.sleep(0)
                pytest.fail("Primary request exceeded its budget")
            return await original(endpoint, query, profile=profile)

        monkeypatch.setattr(provider, "retrieve", delay_primary)
    service = provider.OverpassProvider()
    lon, lat = place.center
    search = NearbySearch(latitude=lat, longitude=lon, radius_km=1)
    profile = local_business_profile("I want to open a gym in Pune.")

    async def check():
        dataset = await service.fetch_nearby(search, profile=profile)
        result = score("custom", dataset, search=search, business_profile=profile)
        assert dataset.source.provider_url == BACKUP
        assert dataset.source.dataset_timestamp == date
        assert result.status == "complete"
        assert {point.category for point in result.points} == {"custom", "office"}
        repeated = await service.fetch_nearby(search, profile=profile)
        assert repeated.source.state == "cached"
        assert repeated.source.provider_url == BACKUP

    asyncio.run(check())
    assert [url for url, _ in calls] == [PRIMARY, BACKUP]
    assert calls[0][1] == calls[1][1]


def test_successful_empty_primary_does_not_query_backup(monkeypatch, overpass):
    place, date, payload = overpass
    calls = mock_endpoints(
        monkeypatch, lambda _: httpx.Response(200, json={**payload, "elements": []})
    )
    dataset = asyncio.run(provider.OverpassProvider().fetch(place))
    assert dataset.source.dataset_timestamp == date
    assert dataset.source.provider_url == PRIMARY
    assert dataset.points == []
    assert score("cafe", dataset, place).ranking_limit == "empty_sample"
    assert [url for url, _ in calls] == [PRIMARY]


@pytest.mark.parametrize("backup_url", [BACKUP, PRIMARY, ""])
def test_failed_live_endpoints_use_snapshot_and_preserve_its_source(
    monkeypatch, overpass, tmp_path, backup_url
):
    place, date, payload = overpass
    monkeypatch.setenv("BIZSPOT_OVERPASS_FALLBACK_URL", backup_url)
    bounds = evidence_bounds(place)
    snapshot = provider.Snapshot(
        payload=provider.OverpassResponse.model_validate(payload),
        retrieved_at=date,
        provider_url=provider.EXTRACT_URL,
        query_sha256=hashlib.sha256(provider.build_query(bounds).encode()).hexdigest(),
    )
    (tmp_path / f"{place.id}.json").write_text(snapshot.model_dump_json(), encoding="utf8")
    calls = mock_endpoints(monkeypatch, lambda _: httpx.Response(503))
    dataset = asyncio.run(provider.OverpassProvider().fetch(place))
    assert dataset.source.state == "snapshot"
    assert dataset.source.dataset_timestamp == date
    assert dataset.source.provider_url == provider.EXTRACT_URL
    assert [url for url, _ in calls] == ([PRIMARY, BACKUP] if backup_url == BACKUP else [PRIMARY])


@pytest.mark.parametrize("backup_age", [timedelta(hours=2), timedelta(days=8)])
def test_stale_primary_uses_newer_backup_with_its_original_date(monkeypatch, overpass, backup_age):
    place, now, payload = overpass
    primary_date = now - timedelta(days=9)
    backup_date = now - backup_age

    def respond(host):
        date = primary_date if host == "overpass.private.coffee" else backup_date
        return httpx.Response(
            200, json={**payload, "osm3s": {"timestamp_osm_base": date.isoformat()}}
        )

    calls = mock_endpoints(monkeypatch, respond)
    service = provider.OverpassProvider()
    dataset = asyncio.run(service.fetch(place))
    assert dataset.source.provider_url == BACKUP
    assert dataset.source.dataset_timestamp == backup_date
    result = score("cafe", dataset, place)
    if backup_age > timedelta(days=7):
        assert result.ranking_limit == "stale_evidence"
        assert all(area.suitability is None for area in result.areas)
    else:
        assert result.status == "complete"
    assert [url for url, _ in calls] == [PRIMARY, BACKUP]


def test_stale_live_result_picks_up_a_current_snapshot_during_cooldown(
    monkeypatch, overpass, tmp_path
):
    place, now, payload = overpass
    stale_date = now - timedelta(days=8)
    stale = {**payload, "osm3s": {"timestamp_osm_base": stale_date.isoformat()}}
    calls = mock_endpoints(monkeypatch, lambda _: httpx.Response(200, json=stale))
    service = provider.OverpassProvider()

    async def check():
        first = await service.fetch(place)
        assert first.source.dataset_timestamp == stale_date
        assert score("cafe", first, place).ranking_limit == "stale_evidence"

        snapshot = provider.Snapshot(
            payload=provider.OverpassResponse.model_validate(payload),
            retrieved_at=now,
            provider_url=provider.EXTRACT_URL,
            query_sha256=hashlib.sha256(
                provider.build_query(evidence_bounds(place)).encode()
            ).hexdigest(),
        )
        (tmp_path / f"{place.id}.json").write_text(snapshot.model_dump_json(), encoding="utf8")
        from_snapshot = await service.fetch(place)
        assert from_snapshot.source.state == "snapshot"
        assert from_snapshot.source.dataset_timestamp == now
        assert from_snapshot.source.provider_url == provider.EXTRACT_URL
        assert score("cafe", from_snapshot, place).status == "complete"

        another_search = await provider.OverpassProvider().fetch(place)
        assert another_search.source.dataset_timestamp == now

    asyncio.run(check())
    assert [url for url, _ in calls] == [PRIMARY, BACKUP, PRIMARY, BACKUP]
