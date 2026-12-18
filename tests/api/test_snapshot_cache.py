import asyncio
import hashlib
import os
from datetime import UTC, datetime, timedelta

import pytest

from bizspot import provider as evidence
from bizspot.locations import evidence_bounds, get_location, kalyan
from bizspot.models import BusinessProfile, NearbySearch
from bizspot.nearby import EVIDENCE_RADIUS_METRES, bounds_around, covers_bounds
from bizspot.scoring import score


@pytest.fixture
def snapshot_provider(tmp_path):
    provider = evidence.OverpassProvider()
    provider.snapshot_only = True
    provider.snapshot_dir = tmp_path / "presets"
    provider.snapshot_dir.mkdir()
    provider.custom_snapshot_dir = tmp_path / "custom"
    provider.custom_snapshot_dir.mkdir()
    provider.snapshot = tmp_path / "kalyan-pilot.json"
    return provider


def write_snapshot(path, place, date, *, custom=False, elements=()):
    bounds = evidence_bounds(place)
    digest = (
        evidence.custom_snapshot_digest(bounds)
        if custom
        else hashlib.sha256(evidence.build_query(bounds).encode()).hexdigest()
    )
    snapshot = evidence.Snapshot(
        query_sha256=digest,
        retrieved_at=datetime.now(UTC),
        payload=evidence.OverpassResponse(
            osm3s=evidence.Replica(timestamp_osm_base=date), elements=list(elements)
        ),
    )
    path.write_text(snapshot.model_dump_json(), encoding="utf-8")


@pytest.mark.parametrize("custom", [False, True])
def test_named_search_reloads_a_replaced_snapshot_and_reuses_unchanged_files(
    snapshot_provider, monkeypatch, custom
):
    profile = (
        BusinessProfile(
            name="Bakery",
            competitor_tags=[{"key": "shop", "value": "bakery"}],
            customer_places=["school"],
        )
        if custom
        else None
    )
    provider = snapshot_provider
    place = get_location(1259229)
    directory = provider.custom_snapshot_dir if custom else provider.snapshot_dir
    file = directory / f"{place.id}.json"
    new_date = datetime.now(UTC) - timedelta(hours=1)
    old_date = new_date - timedelta(days=1)
    write_snapshot(file, place, old_date, custom=custom)
    original = provider.read_snapshot
    reads = []

    def record_read(*args, **kwargs):
        reads.append(1)
        return original(*args, **kwargs)

    monkeypatch.setattr(provider, "read_snapshot", record_read)

    async def check():
        first = await provider.fetch(place, profile=profile)
        assert first.source.dataset_timestamp == old_date
        assert await provider.fetch(place, profile=profile) is first
        assert len(reads) == 1

        replacement = directory / "replacement.tmp"
        write_snapshot(replacement, place, new_date, custom=custom)
        stat = file.stat()
        os.utime(replacement, ns=(stat.st_atime_ns, stat.st_mtime_ns))
        replacement.replace(file)
        latest = await provider.fetch(place, profile=profile)
        assert latest.source.dataset_timestamp == new_date
        assert len(reads) == 2

    asyncio.run(check())


def test_nearby_refreshes_a_cached_gap_and_existing_snapshot_after_file_changes(
    snapshot_provider,
):
    provider = snapshot_provider
    place = get_location(1259229)
    lon, lat = place.center
    search = NearbySearch(latitude=lat, longitude=lon, radius_km=1)
    file = provider.snapshot_dir / f"{place.id}.json"
    now = datetime.now(UTC)

    async def check():
        assert await provider.fetch_nearby(search) is None
        write_snapshot(file, place, now - timedelta(days=1))
        first = await provider.fetch_nearby(search)
        assert first is not None
        assert first.source.dataset_timestamp == now - timedelta(days=1)

        write_snapshot(file, place, now)
        latest = await provider.fetch_nearby(search)
        assert latest.source.dataset_timestamp == now
        file.unlink()
        assert await provider.fetch_nearby(search) is None

    asyncio.run(check())


def test_live_outage_sees_new_snapshot_during_retry_cooldown(snapshot_provider, monkeypatch):
    provider = snapshot_provider
    provider.snapshot_only = False
    place = kalyan()
    now = datetime.now(UTC)
    write_snapshot(provider.snapshot, place, now - timedelta(days=1))
    calls = []

    async def unavailable(*args, **kwargs):
        calls.append(1)
        raise TimeoutError

    monkeypatch.setattr(evidence, "retrieve", unavailable)

    async def check():
        first = await provider.fetch(place)
        assert first.source.dataset_timestamp == now - timedelta(days=1)
        write_snapshot(provider.snapshot_dir / f"{place.id}.json", place, now)
        latest = await provider.fetch(place)
        assert latest.source.dataset_timestamp == now
        assert len(calls) == 1

    asyncio.run(check())


def test_live_fallback_rechecks_snapshot_changed_during_an_inflight_retry(
    snapshot_provider, monkeypatch
):
    provider = snapshot_provider
    provider.snapshot_only = False
    monkeypatch.setattr(evidence, "FAILURE_COOLDOWN", timedelta(0))
    place = kalyan()
    now = datetime.now(UTC)
    file = provider.snapshot_dir / f"{place.id}.json"
    write_snapshot(file, place, now - timedelta(days=1))
    calls = []

    async def unavailable(*args, **kwargs):
        calls.append(1)
        if len(calls) == 2:
            write_snapshot(file, place, now)
        raise TimeoutError

    monkeypatch.setattr(evidence, "retrieve", unavailable)

    async def check():
        first = await provider.fetch(place)
        assert first.source.dataset_timestamp == now - timedelta(days=1)
        latest = await provider.fetch(place)
        assert latest.source.dataset_timestamp == now
        assert len(calls) == 2

    asyncio.run(check())


@pytest.mark.parametrize("custom", [False, True])
def test_named_search_reuses_overlapping_snapshot_until_exact_file_arrives(
    snapshot_provider, monkeypatch, custom
):
    provider = snapshot_provider
    origin = get_location(1259229)
    lon, lat = origin.center
    target = origin.model_copy(
        update={"id": 2, "name": "Nearby locality", "center": (lon + 0.035, lat)}
    )
    distant = target.model_copy(update={"id": 3, "center": (lon + 1, lat)})
    places = {place.id: place for place in (origin, target, distant)}
    monkeypatch.setattr(evidence, "get_location", places.get)
    profile = (
        BusinessProfile(
            name="Bakery",
            competitor_tags=[{"key": "shop", "value": "bakery"}],
            customer_places=["school"],
        )
        if custom
        else None
    )
    directory = provider.custom_snapshot_dir if custom else provider.snapshot_dir
    file = directory / f"{origin.id}.json"
    now = datetime.now(UTC)
    competitor = {"shop": "bakery"} if custom else {"amenity": "cafe"}
    anchor = {"amenity": "school"} if custom else {"amenity": "college"}
    elements = [
        evidence.Element(type="node", id=1, lat=lat, lon=lon + 0.028, tags=competitor),
        evidence.Element(type="node", id=2, lat=lat, lon=lon + 0.028, tags=anchor),
        evidence.Element(type="node", id=3, lat=lat, lon=lon - 0.02, tags=competitor),
    ]

    async def check():
        assert await provider.fetch(target, profile=profile) is None
        write_snapshot(file, origin, now - timedelta(hours=1), custom=custom, elements=elements)
        snapshot = await provider.fetch(target, profile=profile)
        assert snapshot is not None and snapshot.source.state == "snapshot"
        _, west, _, east = snapshot.source.geographic_bounds
        assert west == evidence_bounds(target)[1]
        assert east == evidence_bounds(origin)[3]
        assert snapshot.source.dataset_timestamp == now - timedelta(hours=1)
        assert snapshot.source.sample_size == 2
        assert {poi.id for poi in snapshot.points} == {"node/1", "node/2"}
        result = score("custom" if custom else "cafe", snapshot, target, business_profile=profile)
        assert result.location == target
        assert result.status == "complete" and result.partial_coverage
        uncovered = [
            area
            for area in result.areas
            if not covers_bounds(
                snapshot.source.geographic_bounds,
                bounds_around(area.center, EVIDENCE_RADIUS_METRES),
            )
        ]
        assert uncovered
        for area in uncovered:
            assert area.suitability is None
            assert area.anchor_count is None and area.competitor_count is None
        assert await provider.fetch(target, profile=profile) is snapshot
        assert await provider.fetch(distant, profile=profile) is None

        write_snapshot(directory / f"{target.id}.json", target, now, custom=custom)
        exact = await provider.fetch(target, profile=profile)
        assert exact.source.dataset_timestamp == now
        assert exact.source.geographic_bounds == evidence_bounds(target)
        assert not score(
            "custom" if custom else "cafe", exact, target, business_profile=profile
        ).partial_coverage

    asyncio.run(check())


@pytest.mark.parametrize("nearby", [False, True])
def test_snapshot_selection_rechecks_at_cutoff_and_uses_current_partial_window(
    snapshot_provider, monkeypatch, nearby
):
    service = snapshot_provider
    place = get_location(1259229)
    lon, lat = place.center
    offset = place.model_copy(update={"id": 2, "center": (lon + 0.035, lat)})
    places = {candidate.id: candidate for candidate in (place, offset)}
    monkeypatch.setattr(evidence, "get_location", places.get)
    now = datetime.now(UTC)
    old_date = now - timedelta(days=7) + timedelta(minutes=1)
    current_date = now - timedelta(hours=1)
    notes = [
        evidence.Element(type="node", id=1, lat=lat, lon=lon + 0.022, tags={"amenity": "cafe"}),
        evidence.Element(type="node", id=2, lat=lat, lon=lon + 0.022, tags={"amenity": "college"}),
    ]
    exact = service.snapshot_dir / f"{place.id}.json"
    partial = service.snapshot_dir / f"{offset.id}.json"
    write_snapshot(exact, place, old_date)
    write_snapshot(partial, offset, current_date, elements=notes)
    search = NearbySearch(latitude=lat, longitude=lon, radius_km=3)

    class ControlledClock(datetime):
        clock = old_date + timedelta(days=7) - timedelta(minutes=1)

        @classmethod
        def now(cls, tz=None):
            return cls.clock.astimezone(tz)

    monkeypatch.setattr(evidence, "datetime", ControlledClock)

    async def fetch():
        return await (service.fetch_nearby(search) if nearby else service.fetch(place))

    async def check():
        full = await fetch()
        assert full.source.dataset_timestamp == old_date
        ControlledClock.clock += timedelta(minutes=2)
        reused = await fetch()
        result = score(
            "cafe",
            reused,
            search=search if nearby else None,
            location=None if nearby else place,
            as_of=ControlledClock.clock,
        )
        assert reused.source.dataset_timestamp == current_date
        assert result.partial_coverage
        assert any(area.suitability is not None for area in result.areas)
        uncovered = [
            area
            for area in result.areas
            if not covers_bounds(
                reused.source.geographic_bounds,
                bounds_around(area.center, EVIDENCE_RADIUS_METRES),
            )
        ]
        assert uncovered and all(area.suitability is None for area in uncovered)

    asyncio.run(check())
