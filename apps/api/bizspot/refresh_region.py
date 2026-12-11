"""Verify a regional OSM extract and prepare a reviewable evidence refresh."""

import argparse
import hashlib
import json
import math
import re
import shutil
from datetime import datetime
from itertools import pairwise
from pathlib import Path
from uuid import uuid4

from .import_extract import import_combined_batch
from .locations import Bounds, evidence_bounds, get_location
from .models import Location, Position
from .nearby import in_bounds
from .provider import OverpassProvider, public_source_url
from .scoring import RANKABLE_AGE, audit_categories

Polygon = list[list[Position]]


def _verify_extract(source: Path, checksum: Path) -> dict[str, str]:
    fields = checksum.read_text(encoding="utf-8-sig").split()
    expected = fields[0].lower() if fields else ""
    if re.fullmatch(r"[0-9a-f]{32}", expected):
        algorithm = "md5"
    elif re.fullmatch(r"[0-9a-f]{64}", expected):
        algorithm = "sha256"
    else:
        raise ValueError("Use a publisher checksum beginning with an MD5 or SHA-256 digest")
    with source.open("rb") as stream:
        actual = hashlib.file_digest(
            stream, lambda: hashlib.new(algorithm, usedforsecurity=False)
        ).hexdigest()
    if actual != expected:
        raise ValueError(f"Extract checksum mismatch ({algorithm})")
    return {"algorithm": algorithm, "digest": actual}


def _polygons(shape: dict) -> list[Polygon]:
    kind = shape["type"]
    if kind == "FeatureCollection":
        return [polygon for feature in shape["features"] for polygon in _polygons(feature)]
    if kind == "Feature":
        return _polygons(shape["geometry"])
    if kind not in {"Polygon", "MultiPolygon"}:
        raise ValueError("Use a GeoJSON Polygon or MultiPolygon boundary")
    raw_polygons = [shape["coordinates"]] if kind == "Polygon" else shape["coordinates"]
    polygons = []
    for raw_polygon in raw_polygons:
        polygon = []
        for raw_ring in raw_polygon:
            ring = []
            for x, y, *_ in raw_ring:
                if not (-180 <= x <= 180 and -90 <= y <= 90 and math.isfinite(x + y)):
                    raise ValueError("Boundary coordinates must be WGS84 longitude and latitude")
                ring.append((x, y))
            if len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError("Boundary rings must be closed polygons")
            polygon.append(ring)
        if not polygon:
            raise ValueError("Missing boundary exterior ring")
        polygons.append(polygon)
    return polygons


def read_boundary(raw: bytes) -> list[Polygon]:
    try:
        polygons = _polygons(json.loads(raw))
    except (KeyError, TypeError) as error:
        raise ValueError("Invalid GeoJSON boundary") from error
    if not polygons:
        raise ValueError("The boundary contains no polygons")
    return polygons


def _crosses_window(a: Position, b: Position, window: Bounds) -> bool:
    if in_bounds(a, window) or in_bounds(b, window):
        return True
    south, west, north, east = window
    x1, y1 = a
    x2, y2 = b
    if x1 != x2:
        for x in (west, east):
            if min(x1, x2) <= x <= max(x1, x2):
                y = y1 + (x - x1) * (y2 - y1) / (x2 - x1)
                if south <= y <= north:
                    return True
    if y1 != y2:
        for y in (south, north):
            if min(y1, y2) <= y <= max(y1, y2):
                x = x1 + (y - y1) * (x2 - x1) / (y2 - y1)
                if west <= x <= east:
                    return True
    return False


def _ring_contains(ring: list[Position], point: Position) -> bool:
    lon, lat = point
    inside = False
    for (x1, y1), (x2, y2) in pairwise(ring):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def covers_window(polygons: list[Polygon], window: Bounds) -> bool:
    south, west, _, _ = window
    corner = (west, south)
    for exterior, *holes in polygons:
        if not _ring_contains(exterior, corner) or any(
            _ring_contains(hole, corner) for hole in holes
        ):
            continue
        if not any(
            _crosses_window(a, b, window) for ring in (exterior, *holes) for a, b in pairwise(ring)
        ):
            return True
    return False


def _selected_places(location_ids: list[int], boundary: list[Polygon]) -> dict[int, Location]:
    places = {}
    uncovered = []
    for id_ in dict.fromkeys(location_ids):
        place = get_location(id_)
        if place is None:
            raise ValueError(f"Unknown India location ID: {id_}")
        if not covers_window(boundary, evidence_bounds(place)):
            uncovered.append(f"{place.name} ({id_})")
        places[id_] = place
    if not places:
        raise ValueError("Select at least one location ID")
    if uncovered:
        raise ValueError("Evidence window outside extract boundary: " + ", ".join(uncovered))
    return places


def _comparison(staged: Path, places: dict[int, Location], baseline: OverpassProvider) -> dict:
    preset = json.loads((staged / "snapshots" / "coverage.json").read_bytes())
    custom = json.loads((staged / "custom-snapshots" / "coverage.json").read_bytes())
    custom_rows = {row["location"]["id"]: row for row in custom["locations"]}
    as_of = datetime.fromisoformat(preset["retrieved_at"])
    dataset_date = datetime.fromisoformat(preset["dataset_timestamp"])
    rows = []
    preset_ids = {row["location"]["id"] for row in preset["locations"]}
    for row in preset["locations"]:
        id_ = row["location"]["id"]
        place = places[id_]
        previous = baseline.read_snapshot(place, as_of=as_of)
        previous_categories = audit_categories(previous, place, as_of)
        rows.append(
            {
                "location": row["location"],
                "evidence_bounds": row["evidence_bounds"],
                "previous_dataset_timestamp": (
                    previous.source.dataset_timestamp.isoformat() if previous else None
                ),
                "previous_mapped_records": previous.source.sample_size if previous else None,
                "candidate_mapped_records": row["mapped_records"],
                "preset_snapshot": row["snapshot"],
                "custom_snapshot": custom_rows.get(id_, {}).get("snapshot"),
                "categories": {
                    category: {
                        "before": previous_categories[category],
                        "after": current,
                        "ranked_cell_change": current["ranked_cells"]
                        - previous_categories[category]["ranked_cells"],
                    }
                    for category, current in row["categories"].items()
                },
            }
        )
    return {
        "provider_url": preset["provider_url"],
        "attribution": preset["attribution"],
        "license_url": preset["license_url"],
        "dataset_timestamp": preset["dataset_timestamp"],
        "rankable_until": (dataset_date + RANKABLE_AGE).isoformat(),
        "compared_at": preset["retrieved_at"],
        "locations": rows,
        "custom_only_locations": [row for id_, row in custom_rows.items() if id_ not in preset_ids],
    }


def _renewal_selection(audit: Path, provider_url: str) -> tuple[list[int], list[int], datetime]:
    report = json.loads(audit.read_bytes())
    dates = []
    selections = []
    try:
        plans = (report["preset_refresh_plan"], report["custom_refresh_plan"])
        if (
            report["unknown_snapshot_ids"]
            or plans[1]["unknown_snapshot_ids"]
            or any(plan["unavailable_snapshot_ids"] for plan in plans)
        ):
            raise ValueError(
                "Resolve unavailable and unknown snapshot IDs before renewing from the audit"
            )
        for plan in plans:
            ids = []
            for batch in plan["batches"]:
                if batch["provider_url"] != provider_url:
                    continue
                timestamp = datetime.fromisoformat(batch["dataset_timestamp"])
                if timestamp.utcoffset() is None:
                    raise ValueError("Audit dataset timestamps must include a timezone")
                dates.append(timestamp)
                ids.extend(row["id"] for row in batch["locations"])
            if any(type(id_) is not int or id_ < 1 for id_ in ids):
                raise ValueError("Audit snapshot IDs must be positive integers")
            selections.append(list(dict.fromkeys(ids)))
    except (KeyError, TypeError) as error:
        raise ValueError(
            "Use a coverage audit containing preset and custom refresh plans"
        ) from error
    preset_ids, custom_ids = selections
    if not (preset_ids or custom_ids):
        raise ValueError("The audit has no snapshot windows for this source URL")
    return preset_ids, custom_ids, max(dates)


def refresh_region(
    source: Path,
    checksum: Path,
    boundary: Path,
    destination: Path,
    location_ids: list[int],
    provider_url: str,
    *,
    custom_location_ids: list[int] | None = None,
    newer_than: datetime | None = None,
) -> None:
    if destination.exists():
        raise FileExistsError(f"Choose a new refresh output directory: {destination}")
    if not public_source_url(provider_url):
        raise ValueError("Use a recognized public extract source URL")
    boundary_data = boundary.read_bytes()
    custom_ids = location_ids if custom_location_ids is None else custom_location_ids
    places = _selected_places([*location_ids, *custom_ids], read_boundary(boundary_data))
    preset_places = {id_: places[id_] for id_ in location_ids}
    custom_places = {id_: places[id_] for id_ in custom_ids}
    original = source.stat()
    verified = _verify_extract(source, checksum)
    # Inherit the output parent’s permissions when the candidate is published on Windows.
    parent = destination.parent.resolve(strict=True)
    staged = parent / f".refresh-{uuid4().hex}.staging"
    staged.mkdir()
    try:
        import_combined_batch(
            source,
            staged,
            preset_places,
            provider_url,
            custom_places=custom_places,
            newer_than=newer_than,
        )
        current = source.stat()
        if (current.st_size, current.st_mtime_ns) != (original.st_size, original.st_mtime_ns):
            raise ValueError("The source extract changed during the refresh")
        report = _comparison(staged, places, OverpassProvider())
        report["extract_checksum"] = verified
        report["boundary_sha256"] = hashlib.sha256(boundary_data).hexdigest()
        (staged / "comparison.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        (staged / "NOTICE.md").write_text(
            f"# OpenStreetMap evidence\n\n{report['attribution']}. "
            f"[Open Database License 1.0]({report['license_url']})\n\n"
            f"[Regional extract]({provider_url}) dated {report['dataset_timestamp']}.\n",
            encoding="utf-8",
        )
        if destination.exists():
            raise FileExistsError(f"Choose a new refresh output directory: {destination}")
        staged.rename(destination)
    finally:
        if staged.exists():
            shutil.rmtree(staged)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Download the regional OSM PBF")
    parser.add_argument("checksum", type=Path, help="Publisher MD5 or SHA-256 file")
    parser.add_argument("boundary", type=Path, help="Publisher GeoJSON coverage boundary")
    parser.add_argument("destination", type=Path, help="New candidate output directory")
    parser.add_argument("--source-url", required=True)
    selection = parser.add_mutually_exclusive_group(required=True)
    selection.add_argument("--location-id", action="append", type=int)
    selection.add_argument(
        "--renew-from-audit",
        type=Path,
        help="Renew the source's preset and custom windows from a coverage audit",
    )
    args = parser.parse_args()
    try:
        location_ids, custom_ids, newer_than = (
            _renewal_selection(args.renew_from_audit, args.source_url)
            if args.renew_from_audit
            else (args.location_id, None, None)
        )
        refresh_region(
            args.source,
            args.checksum,
            args.boundary,
            args.destination,
            location_ids,
            args.source_url,
            custom_location_ids=custom_ids,
            newer_than=newer_than,
        )
    except (OSError, ValueError, RuntimeError) as error:
        parser.error(str(error))
    print(f"Review {args.destination / 'comparison.json'} before publishing snapshots.")


if __name__ == "__main__":
    main()
