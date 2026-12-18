import asyncio
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import UTC, datetime, timedelta

import httpx

from bizspot import analysis_context, main
from bizspot.analysis_context import SharedAnalysisContext
from bizspot.locations import get_location
from bizspot.models import EvidenceSource, NearbySearch
from bizspot.provider import RANKABLE_AGE
from bizspot.scoring import score


def test_workers_reopen_named_and_nearby_analyses_from_the_same_file(tmp_path):
    path = tmp_path / "analysis.sqlite3"
    writer = SharedAnalysisContext(path)
    named = writer.remember(score("cafe", None, get_location(1259229)))
    nearby = writer.remember(
        score("pharmacy", None, search=NearbySearch(latitude=18.52, longitude=73.85, radius_km=2))
    )
    reader = SharedAnalysisContext(path)
    assert reader.get(named.analysis_id) == named
    assert reader.get(nearby.analysis_id) == nearby
    assert "population" not in named.model_dump()["location"]


def test_shared_retention_is_bounded_during_concurrent_writes(tmp_path):
    path = tmp_path / "analysis.sqlite3"
    stores = [SharedAnalysisContext(path, capacity=3) for _ in range(6)]
    result = score("cafe", None)
    with ThreadPoolExecutor(max_workers=6) as threads:
        issued = list(threads.map(lambda store: store.remember(result), stores))
    reader = SharedAnalysisContext(path, capacity=3)
    assert len({entry.analysis_id for entry in issued}) == 6
    assert sum(reader.get(entry.analysis_id) is not None for entry in issued) == 3


def test_shared_cache_expires_at_ttl_or_ranking_cutoff_and_prunes_rows(tmp_path, monkeypatch):
    start = datetime(2026, 12, 8, 12, tzinfo=UTC)
    clock = [start.timestamp()]
    monkeypatch.setattr(analysis_context, "time", lambda: clock[0])
    store = SharedAnalysisContext(tmp_path / "analysis.sqlite3", lifetime=5)
    base = score("cafe", None)
    evidence = EvidenceSource(
        retrieved_at=start,
        dataset_timestamp=start - RANKABLE_AGE + timedelta(seconds=2),
        geographic_bounds=base.bounds,
        provider_url=None,
        sample_size=1,
        state="snapshot",
    )
    ranked = store.remember(base.model_copy(update={"status": "complete", "source": evidence}))
    limited = store.remember(base.model_copy(update={"status": "limited", "source": evidence}))
    assert store.get(ranked.analysis_id) == ranked
    clock[0] += 2
    assert store.get(ranked.analysis_id) is None
    assert store.get(limited.analysis_id) == limited
    clock[0] += 3
    assert store.get(limited.analysis_id) is None
    store.prune()
    with closing(sqlite3.connect(store.path)) as connection:
        assert connection.execute("SELECT COUNT(*) FROM analysis_references").fetchone() == (0,)


def test_cache_failure_keeps_analysis_available_and_returns_503_for_followups(
    tmp_path, monkeypatch
):
    class UnavailableMap:
        async def fetch(self, _place):
            return None

    monkeypatch.setattr(main, "analysis_context", SharedAnalysisContext(tmp_path))
    monkeypatch.setattr(main, "provider", UnavailableMap())

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
        ) as client:
            response = await client.post(
                "/v1/analysis", json={"location_id": 1259229, "category": "cafe"}
            )
            assert response.status_code == 200 and response.json()["analysis_id"] is None
            assert response.json()["location"]["id"] == 1259229
            scope = {"analysis_id": "a" * 32}
            for url, payload in (
                ("/v1/analysis-questions", {**scope, "topic": "top"}),
                ("/v1/property-listings/search", scope),
            ):
                failure = await client.post(url, json=payload)
                assert failure.status_code == 503
                assert "temporarily unavailable" in failure.json()["detail"]

    asyncio.run(exercise())
