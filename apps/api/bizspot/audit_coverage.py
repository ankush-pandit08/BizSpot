"""Audit searchable places and offline scoring evidence by GeoNames district."""

import argparse
import json
import sys
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from pathlib import Path

from .locations import alternative_sample_places, catalog_areas, get_location
from .models import Location
from .provider import RANKABLE_AGE, OverpassProvider
from .scoring import CELL_EVIDENCE_STATES, PROFILES, audit_categories


def _category_totals(snapshots: list[dict]) -> dict:
    return {
        category: {
            "places_with_ranked_cells": sum(
                sample["categories"][category]["ranked_cells"] > 0 for sample in snapshots
            ),
            "ranked_cell_results": sum(
                sample["categories"][category]["ranked_cells"] for sample in snapshots
            ),
            "cell_evidence": {
                state: sum(
                    sample["categories"][category]["cell_evidence"][state] for sample in snapshots
                )
                for state in CELL_EVIDENCE_STATES
            },
        }
        for category in PROFILES
    }


def _district_gap(category: dict, has_snapshots: bool) -> str:
    cells = category["cell_evidence"]
    if cells["ranked"]:
        return "ranked"
    if not has_snapshots:
        return "no_snapshot"
    customer = cells["missing_similar_businesses"]
    competition = cells["missing_customer_places"]
    if customer and competition:
        return "signals_not_colocated"
    if customer:
        return "missing_similar_businesses"
    if competition:
        return "missing_customer_places"
    if cells["missing_both"]:
        return "neither_signal"
    if cells["empty_sample"]:
        return "empty_recent_samples"
    return "no_recent_covered_cells"


def _summarize(areas: list[dict]) -> dict:
    districts = [area for area in areas if area["district"] is not None]
    snapshots = [snapshot for area in areas for snapshot in area["snapshots"]]
    return {
        "searchable_places": sum(area["searchable_places"] for area in areas),
        "searchable_places_without_region": sum(
            area["searchable_places"] for area in areas if area["region"] == "India"
        ),
        "searchable_places_without_district": sum(
            area["searchable_places"] for area in areas if area["district"] is None
        ),
        "catalog_districts": len(districts),
        "places_with_snapshot_files": len(snapshots),
        "places_with_usable_snapshots": sum(
            sample["state"] != "unavailable" for sample in snapshots
        ),
        "places_with_recent_snapshots": sum(sample["state"] == "recent" for sample in snapshots),
        "districts_with_snapshot_files": sum(bool(area["snapshots"]) for area in districts),
        "districts_with_ranked_samples": sum(
            any(counts["places_with_ranked_cells"] for counts in area["categories"].values())
            for area in districts
        ),
        "categories": _category_totals(snapshots),
        "district_evidence_gaps": {
            category: dict(
                sorted(
                    Counter(
                        area["categories"][category]["evidence_gap"] for area in districts
                    ).items()
                )
            )
            for category in PROFILES
        },
    }


def _refresh_plan(
    batches: dict[tuple[datetime, str | None], list[dict]],
    unavailable_ids: list[int],
    now: datetime,
    lookahead: timedelta,
) -> dict:
    ordered = []
    for (timestamp, provider_url), locations in sorted(
        batches.items(), key=lambda item: (item[0][0], item[0][1] or "")
    ):
        deadline = timestamp + RANKABLE_AGE
        remaining = deadline - now
        ordered.append(
            {
                "provider_url": provider_url,
                "dataset_timestamp": timestamp.isoformat(),
                "rankable_until": deadline.isoformat(),
                "status": (
                    "expired"
                    if remaining < timedelta(0)
                    else "due"
                    if remaining <= lookahead
                    else "current"
                ),
                "locations": locations,
            }
        )
    return {
        "lookahead_days": lookahead.days,
        "batches": ordered,
        "unavailable_snapshot_ids": unavailable_ids,
    }


def _refresh_location(place: Location) -> dict:
    return {"id": place.id, "name": place.name, "region": place.region}


def _audit_custom_refreshes(
    provider: OverpassProvider, now: datetime, lookahead: timedelta
) -> dict:
    batches = defaultdict(list)
    unavailable_ids = []
    unknown_ids = []
    for id_ in provider.snapshot_location_ids(custom=True):
        place = get_location(id_)
        if place is None:
            unknown_ids.append(id_)
            continue
        metadata = provider.read_custom_snapshot_metadata(place, as_of=now)
        if metadata is None:
            unavailable_ids.append(id_)
            continue
        timestamp, provider_url = metadata
        batches[timestamp.astimezone(UTC), provider_url].append(_refresh_location(place))
    return {
        **_refresh_plan(batches, unavailable_ids, now, lookahead),
        "unknown_snapshot_ids": unknown_ids,
    }


def audit_coverage(
    provider: OverpassProvider, *, as_of: datetime | None = None, refresh_within_days: int = 2
) -> dict:
    now = as_of or datetime.now(UTC)
    if now.utcoffset() is None:
        raise ValueError("The audit time must include a timezone")
    now = now.astimezone(UTC)
    if refresh_within_days < 0:
        raise ValueError("Refresh lookahead must be zero or more days")
    lookahead = timedelta(days=refresh_within_days)
    samples = defaultdict(list)
    sampled_places = defaultdict(list)
    batches = defaultdict(list)
    unavailable_ids = []
    unknown_ids = []
    for id_ in provider.snapshot_location_ids():
        place = get_location(id_)
        if place is None:
            unknown_ids.append(id_)
            continue
        dataset = provider.read_snapshot(place, as_of=now)
        source = dataset.source if dataset else None
        if source:
            timestamp = source.dataset_timestamp.astimezone(UTC)
            batches[timestamp, source.provider_url].append(_refresh_location(place))
        else:
            unavailable_ids.append(id_)
        sampled_places[place.region, place.district].append(place)
        samples[place.region, place.district].append(
            {
                "location": place.model_dump(mode="json", exclude={"population"}),
                "state": (
                    "unavailable"
                    if source is None
                    else "old"
                    if now - source.dataset_timestamp > RANKABLE_AGE
                    else "recent"
                ),
                "source": source.model_dump(mode="json") if source else None,
                "categories": audit_categories(dataset, place, now),
            }
        )

    areas = []
    regions = defaultdict(list)
    needs_alternative = {}
    for row in catalog_areas():
        snapshots = samples[row["region"], row["district"]]
        categories = _category_totals(snapshots)
        for counts in categories.values():
            counts["evidence_gap"] = _district_gap(counts, bool(snapshots))
        area = {
            "region": row["region"],
            "district": row["district"],
            "searchable_places": row["searchable_places"],
            "snapshots": snapshots,
            "categories": categories,
        }
        if row["district"] and not any(
            data["places_with_ranked_cells"] for data in categories.values()
        ):
            if snapshots:
                key = (row["region"], row["district"])
                needs_alternative[key] = sampled_places[key]
                area["next_sample_candidate"] = None
            else:
                area["next_sample_candidate"] = {
                    "id": row["id"],
                    "name": row["name"],
                    "catalog_population": row["population"] or None,
                }
        areas.append(area)
        regions[row["region"]].append(area)

    alternatives = alternative_sample_places(needs_alternative)
    for area in areas:
        candidate = alternatives.get((area["region"], area["district"]))
        if candidate:
            area["next_sample_candidate"] = {
                "id": candidate.id,
                "name": candidate.name,
                "catalog_population": candidate.population or None,
            }

    return {
        "generated_at": now.isoformat(),
        "scope": "GeoNames and supplementary OpenStreetMap place labels, with configured offline snapshots",
        "region_count": sum(region != "India" for region in regions),
        "unknown_snapshot_ids": unknown_ids,
        "summary": _summarize(areas),
        "preset_refresh_plan": _refresh_plan(batches, unavailable_ids, now, lookahead),
        "custom_refresh_plan": _audit_custom_refreshes(provider, now, lookahead),
        "regions": [
            {"region": region, **_summarize(region_areas)}
            for region, region_areas in regions.items()
        ],
        "areas": areas,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--snapshot-dir", type=Path, help="Directory of GeoNames ID-named snapshots"
    )
    parser.add_argument(
        "--custom-snapshot-dir", type=Path, help="Directory of custom business snapshots"
    )
    parser.add_argument("--kalyan-snapshot", type=Path, help="Legacy Kalyan fallback snapshot")
    parser.add_argument("--output", type=Path, help="Write the report to a UTF-8 JSON file")
    parser.add_argument(
        "--refresh-within-days",
        type=int,
        default=2,
        help="Flag snapshot batches due within this many days",
    )
    args = parser.parse_args()
    provider = OverpassProvider()
    if args.snapshot_dir is not None:
        provider.snapshot_dir = args.snapshot_dir
    if not provider.snapshot_dir.is_dir():
        parser.error("The configured snapshot directory must exist")
    if args.custom_snapshot_dir is not None:
        if not args.custom_snapshot_dir.is_dir():
            parser.error("--custom-snapshot-dir must be an existing directory")
        provider.custom_snapshot_dir = args.custom_snapshot_dir
    if args.kalyan_snapshot is not None:
        if not args.kalyan_snapshot.is_file():
            parser.error("--kalyan-snapshot must be an existing file")
        provider.snapshot = args.kalyan_snapshot
    try:
        report = audit_coverage(provider, refresh_within_days=args.refresh_within_days)
    except (ValueError, OverflowError) as error:
        parser.error(str(error))
    if args.output is not None:
        args.output.write_text(
            json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
    else:
        json.dump(report, sys.stdout, indent=2)
        sys.stdout.write("\n")


if __name__ == "__main__":
    main()
