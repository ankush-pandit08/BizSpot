import json
import math
from collections import defaultdict
from functools import cache
from itertools import pairwise
from pathlib import Path

from .locations import Bounds
from .models import NearbySearch, Position

METRES_PER_DEGREE = 111_195
EVIDENCE_RADIUS_METRES = 600
BOUNDARY_PATH = Path(__file__).with_name("data") / "india-service-area.json"
Ring = list[Position]
Edge = tuple[Position, Position]
IndexedRing = dict[int, list[Edge]]
LATITUDE_BANDS_PER_DEGREE = 20


def _index_ring(ring: Ring) -> IndexedRing:
    bands = defaultdict(list)
    for start, end in pairwise(ring):
        south, north = sorted((start[1], end[1]))
        if south == north:
            continue
        low = math.floor(south * LATITUDE_BANDS_PER_DEGREE)
        high = math.floor(north * LATITUDE_BANDS_PER_DEGREE)
        for band in range(low, high + 1):
            bands[band].append((start, end))
    return dict(bands)


def distance_metres(origin: Position, point: Position) -> float:
    lon, lat = origin
    east = (point[0] - lon) * math.cos(math.radians(lat)) * METRES_PER_DEGREE
    north = (point[1] - lat) * METRES_PER_DEGREE
    return math.hypot(east, north)


def bounds_around(center: Position, radius_metres: float) -> Bounds:
    lon, lat = center
    dy = radius_metres / METRES_PER_DEGREE
    dx = dy / math.cos(math.radians(lat))
    return (lat - dy, lon - dx, lat + dy, lon + dx)


def nearby_bounds(search: NearbySearch, *, evidence: bool = False) -> Bounds:
    radius = search.radius_km * 1_000 + (EVIDENCE_RADIUS_METRES if evidence else 0)
    bounds = bounds_around(search.center, radius)
    if evidence:
        # Pad outward to a common query grid so evidence keys do not encode an exact device position.
        south, west, north, east = bounds
        return (
            math.floor(south * 1_000) / 1_000,
            math.floor(west * 1_000) / 1_000,
            math.ceil(north * 1_000) / 1_000,
            math.ceil(east * 1_000) / 1_000,
        )
    return bounds


def covers_bounds(coverage: Bounds, window: Bounds) -> bool:
    south, west, north, east = window
    return in_bounds((west, south), coverage) and in_bounds((east, north), coverage)


def in_bounds(point: Position, bounds: Bounds) -> bool:
    lon, lat = point
    south, west, north, east = bounds
    return south <= lat <= north and west <= lon <= east


@cache
def _polygons() -> list[tuple[Bounds, list[IndexedRing]]]:
    polygons = []
    for exterior, *holes in json.loads(BOUNDARY_PATH.read_text(encoding="utf-8")):
        longitudes, latitudes = zip(*exterior, strict=True)
        bounds = (min(latitudes), min(longitudes), max(latitudes), max(longitudes))
        polygons.append((bounds, [_index_ring(ring) for ring in (exterior, *holes)]))
    return polygons


def _in_ring(point: Position, ring: IndexedRing) -> bool:
    lon, lat = point
    inside = False
    band = math.floor(lat * LATITUDE_BANDS_PER_DEGREE)
    for (left, bottom), (right, top) in ring.get(band, []):
        if (bottom > lat) != (top > lat) and lon < left + (right - left) * (lat - bottom) / (
            top - bottom
        ):
            inside = not inside
    return inside


def in_india(point: Position) -> bool:
    return any(
        in_bounds(point, bounds)
        and _in_ring(point, exterior)
        and not any(_in_ring(point, hole) for hole in holes)
        for bounds, (exterior, *holes) in _polygons()
    )
