"""Create a local evidence snapshot from a dated OpenStreetMap PBF extract."""

import argparse
import hashlib
import json
import shutil
from collections import defaultdict
from datetime import UTC, datetime
from math import floor
from pathlib import Path
from uuid import uuid4

from .locations import KALYAN_ID, Bounds, evidence_bounds, get_location
from .models import Location
from .provider import (
    CUSTOM_SNAPSHOT_KEYS,
    EXTRACT_URL,
    MAX_BYTES,
    TAGS,
    Dataset,
    Element,
    OverpassResponse,
    Snapshot,
    build_query,
    custom_snapshot_digest,
    normalize,
    public_source_url,
)
from .scoring import audit_categories

KEEP = {"name", *TAGS}


def _inside(lon: float, lat: float, bounds: Bounds) -> bool:
    south, west, north, east = bounds
    return south <= lat <= north and west <= lon <= east


def _tags(item, custom: bool) -> dict[str, str]:
    tags = dict(item.tags)
    if custom:
        relevant = {
            key: value
            for key, value in tags.items()
            if key in CUSTOM_SNAPSHOT_KEYS or value in TAGS.get(key, {})
        }
        if relevant and "name" in tags:
            relevant["name"] = tags["name"]
        return relevant
    return _preset_tags(tags)


def _preset_tags(tags: dict[str, str]) -> dict[str, str]:
    if not any(tags.get(key) in values for key, values in TAGS.items()):
        return {}
    return {key: value for key, value in tags.items() if key in KEEP}


def _read_extract(
    source: Path,
    bounds_by_id: dict[int, Bounds],
    source_timestamp: str | None,
    *,
    custom: bool = False,
    newer_than: datetime | None = None,
) -> tuple[str, dict[int, list[Element]]]:
    import osmium

    reader = osmium.io.Reader(str(source))
    try:
        timestamp = reader.header().get("osmosis_replication_timestamp")
    finally:
        reader.close()
    timestamp = timestamp or source_timestamp
    if not timestamp:
        raise ValueError(
            "The extract lacks a replication timestamp. Supply its published UTC release timestamp."
        )

    if newer_than is not None:
        dataset_date = datetime.fromisoformat(timestamp)
        if dataset_date.utcoffset() is None:
            raise ValueError("The extract timestamp must include a timezone")
        if dataset_date <= newer_than:
            raise ValueError(f"Renewal needs map data newer than {newer_than.isoformat()}")

    # Index the requested windows by degree so distant places are skipped per element.
    windows: dict[tuple[int, int], list[tuple[int, Bounds]]] = defaultdict(list)
    for location_id, bounds in bounds_by_id.items():
        south, west, north, east = bounds
        for x in range(floor(west), floor(east) + 1):
            for y in range(floor(south), floor(north) + 1):
                windows[x, y].append((location_id, bounds))

    elements: dict[int, list[Element]] = {location_id: [] for location_id in bounds_by_id}
    keys = CUSTOM_SNAPSHOT_KEYS | TAGS.keys() if custom else TAGS.keys()
    for item in (
        osmium.FileProcessor(source)
        .with_locations("sparse_mem_array")
        .with_filter(osmium.filter.KeyFilter(*keys))
    ):
        if not item.is_node() and not item.is_way():
            continue
        tags = _tags(item, custom)
        if not tags:
            continue
        vertices = []
        if item.is_node():
            if not item.location.valid():
                continue
            lon, lat = item.lon, item.lat
            element = Element(type="node", id=item.id, lat=lat, lon=lon, tags=tags)
        else:
            if not item.nodes or any(not node.location.valid() for node in item.nodes):
                continue
            vertices = [(node.lon, node.lat) for node in item.nodes]
            longitudes, latitudes = zip(*vertices, strict=True)
            lon = (min(longitudes) + max(longitudes)) / 2
            lat = (min(latitudes) + max(latitudes)) / 2
            element = Element(type="way", id=item.id, center={"lat": lat, "lon": lon}, tags=tags)
        for location_id, bounds in windows.get((floor(lon), floor(lat)), ()):
            if not _inside(lon, lat, bounds):
                continue
            if vertices and not any(_inside(x, y, bounds) for x, y in vertices):
                continue
            elements[location_id].append(element)
    return timestamp, elements


def _prepare_snapshot(
    elements: list[Element],
    timestamp: str,
    retrieved: datetime,
    provider_url: str,
    bounds: Bounds,
    *,
    custom: bool = False,
) -> tuple[Dataset, str]:
    payload = OverpassResponse.model_validate(
        {
            "osm3s": {"timestamp_osm_base": timestamp},
            "elements": elements,
        }
    )
    dataset = normalize(payload, retrieved, provider_url, "snapshot", bounds)
    snapshot = Snapshot(
        retrieved_at=retrieved,
        provider_url=provider_url,
        query_sha256=custom_snapshot_digest(bounds)
        if custom
        else hashlib.sha256(build_query(bounds).encode()).hexdigest(),
        payload=payload,
    )
    contents = snapshot.model_dump_json(exclude_none=True) + "\n"
    if len(contents.encode("utf-8")) > MAX_BYTES:
        raise ValueError("The snapshot exceeds the API's evidence byte limit")
    return dataset, contents


def _place(location_id: int) -> Location:
    location = get_location(location_id)
    if location is None:
        raise ValueError(f"Unknown India location ID: {location_id}")
    return location


def import_extract(
    source: Path,
    destination: Path,
    location_id: int = KALYAN_ID,
    provider_url: str = EXTRACT_URL,
    source_timestamp: str | None = None,
) -> None:
    if not public_source_url(provider_url):
        raise ValueError("Use a recognized public extract source URL")
    bounds = evidence_bounds(_place(location_id))
    timestamp, elements = _read_extract(source, {location_id: bounds}, source_timestamp)
    dataset, contents = _prepare_snapshot(
        elements[location_id], timestamp, datetime.now(UTC), provider_url, bounds
    )
    if not dataset.points:
        raise ValueError("No supported observations were found for the selected location")
    with destination.open("x", encoding="utf-8", newline="\n") as stream:
        stream.write(contents)
    print(f"Imported {len(dataset.points)} normalized records dated {timestamp}.")


def import_batch(
    source: Path,
    destination: Path,
    location_ids: list[int],
    provider_url: str = EXTRACT_URL,
    source_timestamp: str | None = None,
    *,
    custom: bool = False,
) -> None:
    if not location_ids:
        raise ValueError("Select at least one location ID for the batch")
    if not public_source_url(provider_url):
        raise ValueError("Use a recognized public extract source URL")
    if destination.exists():
        raise FileExistsError(f"Choose a new batch directory: {destination}")
    places = {id_: _place(id_) for id_ in dict.fromkeys(location_ids)}
    bounds = {id_: evidence_bounds(place) for id_, place in places.items()}
    timestamp, elements = _read_extract(source, bounds, source_timestamp, custom=custom)
    _write_batch(
        destination, places, elements, timestamp, datetime.now(UTC), provider_url, custom=custom
    )


def import_combined_batch(
    source: Path,
    destination: Path,
    places: dict[int, Location],
    provider_url: str,
    *,
    custom_places: dict[int, Location] | None = None,
    newer_than: datetime | None = None,
) -> None:
    if custom_places is None:
        custom_places = places
    bounds = {id_: evidence_bounds(place) for id_, place in (places | custom_places).items()}
    timestamp, custom_elements = _read_extract(
        source, bounds, None, custom=True, newer_than=newer_than
    )
    retrieved = datetime.now(UTC)
    preset_elements = {
        id_: [
            element.model_copy(update={"tags": tags})
            for element in custom_elements[id_]
            if (tags := _preset_tags(element.tags))
        ]
        for id_ in places
    }
    _write_batch(
        destination / "snapshots",
        places,
        preset_elements,
        timestamp,
        retrieved,
        provider_url,
        custom=False,
        retain_empty=True,
    )
    _write_batch(
        destination / "custom-snapshots",
        custom_places,
        custom_elements,
        timestamp,
        retrieved,
        provider_url,
        custom=True,
        retain_empty=True,
    )


def _write_batch(
    destination: Path,
    places: dict[int, Location],
    elements: dict[int, list[Element]],
    timestamp: str,
    retrieved: datetime,
    provider_url: str,
    *,
    custom: bool,
    retain_empty: bool = False,
) -> None:
    coverage = []
    # A sibling directory inherits the permissions of the published directory's parent.
    staged = destination.with_name(f".{destination.name}.{uuid4().hex}.staging")
    staged.mkdir()
    try:
        for id_, place in places.items():
            bounds = evidence_bounds(place)
            try:
                dataset, contents = _prepare_snapshot(
                    elements[id_], timestamp, retrieved, provider_url, bounds, custom=custom
                )
            except ValueError as error:
                raise ValueError(f"{place.name} (GeoNames {id_}): {error}") from error
            snapshot_name = None
            records = len(elements[id_]) if custom else len(dataset.points)
            if records or retain_empty:
                snapshot_name = f"{id_}.json"
                (staged / snapshot_name).write_text(contents, encoding="utf-8", newline="\n")
            categories = (
                {}
                if custom
                else audit_categories(dataset if snapshot_name else None, place, retrieved)
            )
            coverage.append(
                {
                    "location": place.model_dump(),
                    "evidence_bounds": bounds,
                    "snapshot": snapshot_name,
                    "mapped_records": records,
                    "categories": categories,
                }
            )
        report = {
            "provider_url": provider_url,
            "attribution": "© OpenStreetMap contributors",
            "license_url": "https://www.openstreetmap.org/copyright",
            "dataset_timestamp": timestamp,
            "retrieved_at": retrieved.isoformat(),
            "locations": coverage,
        }
        (staged / "coverage.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        staged.rename(destination)
    finally:
        if staged.exists():
            shutil.rmtree(staged)
    print(
        f"Audited {len(coverage)} locations dated {timestamp}. See {destination / 'coverage.json'}."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--location-id", type=int, action="append")
    parser.add_argument(
        "--batch", action="store_true", help="Write snapshots and an audit to a new directory"
    )
    parser.add_argument(
        "--custom", action="store_true", help="Build snapshots for custom businesses"
    )
    parser.add_argument("--source-url", default=EXTRACT_URL)
    parser.add_argument("--source-timestamp", help="Published UTC timestamp if the PBF lacks one")
    args = parser.parse_args()
    if args.batch:
        if not args.location_id:
            parser.error("--batch requires at least one --location-id")
        import_batch(
            args.source,
            args.destination,
            args.location_id,
            args.source_url,
            args.source_timestamp,
            custom=args.custom,
        )
    else:
        if args.custom:
            parser.error("--custom requires --batch")
        location_ids = args.location_id or [KALYAN_ID]
        if len(location_ids) != 1:
            parser.error("multiple --location-id values require --batch")
        import_extract(
            args.source, args.destination, location_ids[0], args.source_url, args.source_timestamp
        )
