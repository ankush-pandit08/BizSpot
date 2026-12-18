import asyncio
import hashlib
import logging
import os
from collections import OrderedDict
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

import httpx
from pydantic import AwareDatetime, BaseModel, Field

from .locations import DATA_BOUNDS, KALYAN_ID, Bounds, evidence_bounds, get_location, kalyan
from .map_tags import BUSINESS_TAGS
from .models import BusinessProfile, EvidenceSource, Location, NearbySearch, Poi
from .nearby import in_bounds, nearby_bounds

LOG = logging.getLogger(__name__)
DEFAULT_ENDPOINT = "https://overpass.private.coffee/api/interpreter"
DRESEL_ASIA_ENDPOINT = "https://ovp.dresel.systems/api-as/interpreter"
EXTRACT_URL = "https://download.geofabrik.de/asia/india/western-zone.html"
SOURCE_URLS = {
    DEFAULT_ENDPOINT,
    DRESEL_ASIA_ENDPOINT,
    "https://overpass-api.de/api/interpreter",
    EXTRACT_URL,
}
CACHE_TTL = timedelta(hours=6)
LIVE_REQUEST_TIMEOUT = 23
FALLBACK_RESERVED_TIME = 11
RANKABLE_AGE = timedelta(days=7)
MAX_DATA_AGE = timedelta(days=30)
SOURCE_CLOCK_SKEW = timedelta(minutes=5)
FAILURE_COOLDOWN = timedelta(minutes=3)
MAX_BYTES = 4_000_000
EvidenceKey = int | Bounds | tuple[int | Bounds, tuple]
FileStamp = tuple[int, int, int, int]
SnapshotFiles = dict[Path, FileStamp | None]
TAGS = {
    "amenity": {
        "cafe": "cafe",
        "pharmacy": "pharmacy",
        "college": "campus",
        "university": "campus",
        "school": "school",
        "hospital": "health",
        "clinic": "health",
        "doctors": "health",
        "bus_station": "transport",
    },
    "shop": {
        "supermarket": "grocery",
        "convenience": "grocery",
        "grocery": "grocery",
        "chemist": "pharmacy",
    },
    "railway": {"station": "transport", "halt": "transport"},
    "highway": {"bus_stop": "transport"},
    "office": {"company": "office", "coworking": "office"},
}


CUSTOM_TAGS = TAGS | {
    "amenity": TAGS["amenity"] | {"marketplace": "market"},
    "shop": TAGS["shop"] | {"mall": "retail"},
    "healthcare": {"hospital": "health", "clinic": "health", "doctor": "health"},
}


CUSTOM_SNAPSHOT_KEYS = frozenset(BUSINESS_TAGS)


def custom_snapshot_digest(bounds: Bounds) -> str:
    payload = f"custom-map-v1:{bounds}:{','.join(sorted(CUSTOM_SNAPSHOT_KEYS))}"
    return hashlib.sha256(payload.encode()).hexdigest()


def build_query(bounds: Bounds, profile: BusinessProfile | None = None) -> str:
    box = ",".join(str(value) for value in bounds)
    if profile is not None:
        anchors = {*profile.customer_places, "transport"}
        selectors = {
            (key, value)
            for key, values in CUSTOM_TAGS.items()
            for value, kind in values.items()
            if kind in anchors
        }
        selectors.update((tag.key, tag.value) for tag in profile.competitor_tags)
        clauses = "".join(f'nw["{key}"="{value}"]({box});' for key, value in sorted(selectors))
        return "[out:json][timeout:15];(" + clauses + ");out center;"
    return (
        "[out:json][timeout:15];("
        + "".join(f'nw["{key}"~"^({"|".join(values)})$"]({box});' for key, values in TAGS.items())
        + ");out center;"
    )


QUERY = build_query(DATA_BOUNDS)
QUERY_SHA256 = hashlib.sha256(QUERY.encode()).hexdigest()


class Coordinates(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)


class Element(BaseModel):
    type: Literal["node", "way"]
    id: int = Field(gt=0)
    tags: dict[str, str] = Field(default_factory=dict)
    center: Coordinates | None = None
    lat: float | None = None
    lon: float | None = None


class Replica(BaseModel):
    timestamp_osm_base: AwareDatetime


class OverpassResponse(BaseModel):
    osm3s: Replica
    elements: list[Element] = Field(max_length=15_000)
    remark: str | None = None


class Snapshot(BaseModel):
    retrieved_at: AwareDatetime
    payload: OverpassResponse
    provider_url: str | None = None
    query_sha256: str
    attribution: str = "© OpenStreetMap contributors"
    license_url: str = "https://www.openstreetmap.org/copyright"


@dataclass(frozen=True)
class Dataset:
    points: list[Poi]
    source: EvidenceSource

    @property
    def rankable_until(self) -> datetime:
        return self.source.dataset_timestamp + RANKABLE_AGE


def public_source_url(url: str | None) -> str | None:
    if url in SOURCE_URLS:
        return url
    if url:
        parts = urlsplit(url)
        if (
            parts.scheme == "https"
            and parts.netloc in {"download.geofabrik.de", "download.bbbike.org"}
            and parts.path.startswith(("/asia/india", "/osm/bbbike/"))
            and not parts.query
            and not parts.fragment
        ):
            return url
    return None


def _evidence_timestamp(
    payload: OverpassResponse, retrieved_at: datetime, as_of: datetime | None
) -> datetime:
    timestamp = payload.osm3s.timestamp_osm_base
    now = as_of or datetime.now(UTC)
    age = now - timestamp
    if (
        payload.remark
        or not -SOURCE_CLOCK_SKEW <= age <= MAX_DATA_AGE
        or timestamp > retrieved_at + SOURCE_CLOCK_SKEW
        or retrieved_at > now + SOURCE_CLOCK_SKEW
    ):
        raise ValueError("Overpass returned stale, incomplete, or invalidly dated data")
    return timestamp


def normalize(
    payload: OverpassResponse,
    retrieved_at: datetime,
    endpoint: str | None,
    state: Literal["live", "cached", "snapshot"],
    bounds: Bounds = DATA_BOUNDS,
    profile: BusinessProfile | None = None,
    *,
    as_of: datetime | None = None,
) -> Dataset:
    timestamp = _evidence_timestamp(payload, retrieved_at, as_of)

    points: list[Poi] = []
    seen_ids: set[str] = set()
    named: dict[tuple[str, str], list[tuple[float, float]]] = {}
    south, west, north, east = bounds
    tags = CUSTOM_TAGS if profile is not None else TAGS
    competitor_tags = (
        {(tag.key, tag.value) for tag in profile.competitor_tags} if profile else set()
    )
    allowed_anchors = {*profile.customer_places, "transport"} if profile else set()
    for element in sorted(payload.elements, key=lambda row: (row.type, row.id)):
        id_ = f"{element.type}/{element.id}"
        if id_ in seen_ids:
            continue
        seen_ids.add(id_)
        category = (
            "custom"
            if any(element.tags.get(key) == value for key, value in competitor_tags)
            else next(
                (
                    values[element.tags[key]]
                    for key, values in tags.items()
                    if element.tags.get(key) in values
                    and (profile is None or values[element.tags[key]] in allowed_anchors)
                ),
                None,
            )
        )
        lat = element.center.lat if element.center else element.lat
        lon = element.center.lon if element.center else element.lon
        if (
            not category
            or lat is None
            or lon is None
            or not (south <= lat <= north and west <= lon <= east)
        ):
            continue
        name = " ".join(element.tags.get("name", "").split())[:180] or None
        if name:
            locations = named.setdefault((category, name.casefold()), [])
            if any(abs(lon - x) < 0.00018 and abs(lat - y) < 0.00018 for x, y in locations):
                continue
            locations.append((lon, lat))
        points.append(
            Poi(
                id=id_,
                name=name,
                category=category,
                coordinates=(lon, lat),
                source_url=f"https://www.openstreetmap.org/{id_}",
            )
        )

    return Dataset(
        points,
        EvidenceSource(
            provider_url=public_source_url(endpoint),
            retrieved_at=retrieved_at,
            dataset_timestamp=timestamp,
            geographic_bounds=bounds,
            sample_size=len(points),
            state=state,
        ),
    )


async def retrieve(
    endpoint: str, query: str = QUERY, *, profile: BusinessProfile | None = None
) -> OverpassResponse:
    headers = {
        "Accept": "application/json",
        "User-Agent": "BizSpotAI-pilot/0.1 (+https://github.com/ankush-pandit08/BizSpot)",
    }
    async with (
        asyncio.timeout(LIVE_REQUEST_TIMEOUT),
        httpx.AsyncClient(timeout=httpx.Timeout(18, connect=5)) as client,
    ):
        data = bytearray()
        async with client.stream(
            "GET", endpoint, params={"data": query}, headers=headers
        ) as response:
            response.raise_for_status()
            async for chunk in response.aiter_bytes():
                data.extend(chunk)
                if len(data) > MAX_BYTES:
                    raise ValueError("Overpass response exceeds the pilot byte limit")
    payload = OverpassResponse.model_validate_json(data)
    keep_tags = {"name", *(TAGS if profile is None else CUSTOM_TAGS)}
    if profile is not None:
        keep_tags.update(tag.key for tag in profile.competitor_tags)
    for item in payload.elements:
        item.tags = {key: value for key, value in item.tags.items() if key in keep_tags}
    return payload


def _file_stamp(path: Path) -> FileStamp | None:
    try:
        stat = path.stat()
    except OSError:
        return None
    return stat.st_ino, stat.st_size, stat.st_mtime_ns, stat.st_ctime_ns


@dataclass(frozen=True)
class CachedEvidence:
    dataset: Dataset | None
    recheck_at: datetime
    snapshot_files: SnapshotFiles | None = None

    def snapshots_current(self) -> bool:
        return self.snapshot_files is None or all(
            _file_stamp(path) == stamp for path, stamp in self.snapshot_files.items()
        )


class OverpassProvider:
    def __init__(self) -> None:
        self.endpoint = os.getenv("BIZSPOT_OVERPASS_URL", DEFAULT_ENDPOINT)
        fallback_url = os.getenv("BIZSPOT_OVERPASS_FALLBACK_URL", "").strip()
        self.fallback_endpoint = (
            fallback_url if fallback_url and fallback_url != self.endpoint else None
        )
        snapshot_path = os.getenv("BIZSPOT_SNAPSHOT_PATH")
        default_snapshot = Path(__file__).with_name("data") / "kalyan-pilot.json"
        self.snapshot = Path(snapshot_path) if snapshot_path else default_snapshot
        snapshot_dir = os.getenv("BIZSPOT_SNAPSHOT_DIR")
        bundled_dir = Path(__file__).with_name("data") / "snapshots"
        self.snapshot_dir = Path(snapshot_dir) if snapshot_dir else bundled_dir
        custom_dir = os.getenv("BIZSPOT_CUSTOM_SNAPSHOT_DIR")
        bundled_custom_dir = Path(__file__).with_name("data") / "custom-snapshots"
        self.custom_snapshot_dir = Path(custom_dir) if custom_dir else bundled_custom_dir
        self.snapshot_only = os.getenv("BIZSPOT_DATA_MODE") == "snapshot"
        self.cache: OrderedDict[EvidenceKey, CachedEvidence] = OrderedDict()
        self.inflight: dict[EvidenceKey, asyncio.Task[Dataset | None]] = {}

    async def fetch(
        self, location: Location | None = None, *, profile: BusinessProfile | None = None
    ) -> Dataset | None:
        place = location or kalyan()
        return await self._fetch(place.id, evidence_bounds(place), place, profile)

    async def fetch_nearby(
        self, search: NearbySearch, *, profile: BusinessProfile | None = None
    ) -> Dataset | None:
        bounds = nearby_bounds(search, evidence=True)
        return await self._fetch(bounds, bounds, profile=profile)

    async def _fetch(
        self,
        area_key: int | Bounds,
        bounds: Bounds,
        place: Location | None = None,
        profile: BusinessProfile | None = None,
    ) -> Dataset | None:
        key = (area_key, profile.criteria_key()) if profile is not None else area_key
        cached = self.cache.get(key)
        if cached and datetime.now(UTC) < cached.recheck_at:
            if cached.snapshots_current():
                self.cache.move_to_end(key)
                return self._mark_cached(cached.dataset)
            dataset, files = self._fallback(place, bounds, cached, profile)
            self._remember(key, CachedEvidence(dataset, cached.recheck_at, files))
            return dataset
        if self.snapshot_only:
            dataset, files = self._fallback(place, bounds, None, profile)
            ttl = CACHE_TTL if dataset else FAILURE_COOLDOWN
            self._remember(key, CachedEvidence(dataset, datetime.now(UTC) + ttl, files))
            return dataset
        pending = self.inflight.get(key)
        if pending is None:
            if len(self.inflight) >= 2:
                dataset, _ = self._fallback(place, bounds, cached, profile)
                return dataset
            pending = asyncio.create_task(self._refresh(key, bounds, place, cached, profile))
            self.inflight[key] = pending
        return await asyncio.shield(pending)

    async def _refresh(
        self,
        key: EvidenceKey,
        bounds: Bounds,
        place: Location | None,
        cached: CachedEvidence | None,
        profile: BusinessProfile | None = None,
    ) -> Dataset | None:
        try:
            query = build_query(bounds, profile)
            deadline = asyncio.get_running_loop().time() + LIVE_REQUEST_TIMEOUT
            attempts = [(self.endpoint, deadline)]
            if self.fallback_endpoint:
                attempts = [
                    (self.endpoint, deadline - FALLBACK_RESERVED_TIME),
                    (self.fallback_endpoint, deadline),
                ]
            stale_live: list[Dataset] = []
            for endpoint, attempt_deadline in attempts:
                try:
                    async with asyncio.timeout_at(attempt_deadline):
                        payload = await retrieve(endpoint, query, profile=profile)
                    dataset = normalize(
                        payload, datetime.now(UTC), endpoint, "live", bounds, profile
                    )
                except (httpx.HTTPError, TimeoutError, ValueError) as error:
                    LOG.warning(
                        "%s Overpass request failed for %s: %s",
                        "Primary" if endpoint == self.endpoint else "Backup",
                        f"GeoNames {place.id}" if place else "nearby search",
                        type(error).__name__,
                    )
                    continue
                if datetime.now(UTC) > dataset.rankable_until:
                    stale_live.append(dataset)
                    continue
                self._remember(key, CachedEvidence(dataset, datetime.now(UTC) + CACHE_TTL))
                return dataset
            fallback, files = self._fallback(place, bounds, cached, profile)
            dataset = max(
                (candidate for candidate in (fallback, *stale_live) if candidate is not None),
                key=lambda candidate: candidate.source.dataset_timestamp,
                default=None,
            )
            self._remember(
                key, CachedEvidence(dataset, datetime.now(UTC) + FAILURE_COOLDOWN, files)
            )
            return dataset
        finally:
            self.inflight.pop(key, None)

    def _remember(self, key: EvidenceKey, evidence: CachedEvidence) -> None:
        dataset = evidence.dataset
        if dataset is not None:
            expiry = dataset.source.dataset_timestamp + MAX_DATA_AGE
            if datetime.now(UTC) <= dataset.rankable_until:
                expiry = dataset.rankable_until
            evidence = CachedEvidence(
                dataset, min(evidence.recheck_at, expiry), evidence.snapshot_files
            )
        self.cache[key] = evidence
        self.cache.move_to_end(key)
        if len(self.cache) > 16:
            self.cache.popitem(last=False)

    @staticmethod
    def _mark_cached(dataset: Dataset | None) -> Dataset | None:
        if dataset and dataset.source.state == "live":
            return Dataset(dataset.points, dataset.source.model_copy(update={"state": "cached"}))
        return dataset

    def _fallback(
        self,
        place: Location | None,
        bounds: Bounds,
        cached: CachedEvidence | None,
        profile: BusinessProfile | None = None,
    ) -> tuple[Dataset | None, SnapshotFiles | None]:
        now = datetime.now(UTC)
        cached_live = None
        if (
            cached
            and (dataset := cached.dataset)
            and now - dataset.source.dataset_timestamp <= MAX_DATA_AGE
        ):
            if now <= dataset.rankable_until and cached.snapshots_current():
                return self._mark_cached(dataset), cached.snapshot_files
            if dataset.source.state in {"live", "cached"}:
                cached_live = self._mark_cached(dataset)

        files: SnapshotFiles = {}
        exact = None
        if place is not None:
            paths = self._snapshot_paths(place, custom=profile is not None)
            files = {path: _file_stamp(path) for path in paths}
            exact = self.read_snapshot(place, profile)
            if exact is not None and now <= exact.rankable_until:
                return exact, files
        overlapping, overlapping_files = self._overlapping_snapshot(
            bounds, profile, exclude_id=place.id if place else None
        )
        if overlapping is not None and now <= overlapping.rankable_until:
            return overlapping, files | overlapping_files
        snapshot = exact or overlapping
        if cached_live is not None and (
            snapshot is None
            or cached_live.source.dataset_timestamp > snapshot.source.dataset_timestamp
        ):
            return cached_live, files | overlapping_files
        return snapshot, files | overlapping_files

    def snapshot_location_ids(self, *, custom: bool = False) -> list[int]:
        directory = self.custom_snapshot_dir if custom else self.snapshot_dir
        ids = set()
        for path in directory.glob("*.json"):
            stem = path.stem
            if stem.isascii() and stem.isdecimal() and len(stem) <= 12:
                id_ = int(stem)
                if id_ > 0 and stem == str(id_) and path.is_file():
                    ids.add(id_)
        if not custom and self.snapshot.is_file():
            ids.add(KALYAN_ID)
        return sorted(ids)

    def _overlapping_snapshot(
        self,
        bounds: Bounds,
        profile: BusinessProfile | None = None,
        *,
        exclude_id: int | None = None,
    ) -> tuple[Dataset | None, SnapshotFiles]:
        custom = profile is not None
        directory = self.custom_snapshot_dir if custom else self.snapshot_dir
        files = {directory: _file_stamp(directory)}
        if not custom:
            files[self.snapshot] = _file_stamp(self.snapshot)
        south, west, north, east = bounds
        candidates: list[tuple[Bounds, Dataset]] = []
        for id_ in self.snapshot_location_ids(custom=custom):
            if id_ == exclude_id:
                continue
            place = get_location(id_)
            if place is None:
                continue
            low_lat, low_lon, high_lat, high_lon = evidence_bounds(place)
            overlap = (
                max(south, low_lat),
                max(west, low_lon),
                min(north, high_lat),
                min(east, high_lon),
            )
            if overlap[0] >= overlap[2] or overlap[1] >= overlap[3]:
                continue
            for path in self._snapshot_paths(place, custom=custom):
                files[path] = _file_stamp(path)
            dataset = self.read_snapshot(place, profile)
            if dataset:
                candidates.append((overlap, dataset))
        if not candidates:
            return None, files

        now = datetime.now(UTC)

        def priority(candidate: tuple[Bounds, Dataset]) -> tuple[bool, bool, float, datetime]:
            coverage, dataset = candidate
            low_lat, low_lon, high_lat, high_lon = coverage
            return (
                now <= dataset.rankable_until,
                coverage == bounds,
                (high_lat - low_lat) * (high_lon - low_lon),
                dataset.source.dataset_timestamp,
            )

        coverage, latest = max(candidates, key=priority)
        points = [point for point in latest.points if in_bounds(point.coordinates, coverage)]
        source = latest.source.model_copy(
            update={"geographic_bounds": coverage, "sample_size": len(points)}
        )
        return Dataset(points, source), files

    def _snapshot_paths(self, place: Location, *, custom: bool) -> tuple[Path, ...]:
        directory = self.custom_snapshot_dir if custom else self.snapshot_dir
        canonical = directory / f"{place.id}.json"
        if not custom and place.id == KALYAN_ID:
            return canonical, self.snapshot
        return (canonical,)

    def _read_snapshot(self, place: Location, bounds: Bounds, *, custom: bool) -> Snapshot | None:
        path = next(
            (path for path in self._snapshot_paths(place, custom=custom) if path.is_file()),
            None,
        )
        if path is None:
            return None
        with path.open("rb") as stream:
            raw = stream.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            return None
        snapshot = Snapshot.model_validate_json(raw)
        expected = (
            custom_snapshot_digest(bounds)
            if custom
            else hashlib.sha256(build_query(bounds).encode()).hexdigest()
        )
        return snapshot if snapshot.query_sha256 == expected else None

    def read_custom_snapshot_metadata(
        self, place: Location, *, as_of: datetime | None = None
    ) -> tuple[datetime, str | None] | None:
        """Return the validated date and provider without choosing a business profile."""
        try:
            snapshot = self._read_snapshot(place, evidence_bounds(place), custom=True)
            if snapshot is None:
                return None
            timestamp = _evidence_timestamp(snapshot.payload, snapshot.retrieved_at, as_of)
            return timestamp, public_source_url(snapshot.provider_url)
        except (OSError, ValueError):
            LOG.warning("Custom OpenStreetMap snapshot is unavailable for GeoNames %s", place.id)
            return None

    def read_snapshot(
        self,
        place: Location,
        profile: BusinessProfile | None = None,
        *,
        as_of: datetime | None = None,
    ) -> Dataset | None:
        try:
            bounds = evidence_bounds(place)
            snapshot = self._read_snapshot(place, bounds, custom=profile is not None)
            if snapshot is None:
                return None
            return normalize(
                snapshot.payload,
                snapshot.retrieved_at,
                snapshot.provider_url,
                "snapshot",
                bounds,
                profile,
                as_of=as_of,
            )
        except (OSError, ValueError):
            LOG.warning(
                "Configured Overpass snapshot is unavailable or invalid for GeoNames %s", place.id
            )
            return None
