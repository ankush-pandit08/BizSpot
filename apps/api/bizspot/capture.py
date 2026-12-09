"""Capture one bounded, redistributable ODbL snapshot for an Indian location."""

import argparse
import asyncio
import hashlib
import os
from datetime import UTC, datetime
from pathlib import Path

from .locations import KALYAN_ID, evidence_bounds, get_location
from .provider import DEFAULT_ENDPOINT, Snapshot, build_query, normalize, retrieve


async def capture(destination: Path, location_id: int = KALYAN_ID) -> None:
    location = get_location(location_id)
    if location is None:
        raise ValueError("Unknown India location ID")
    bounds = evidence_bounds(location)
    query = build_query(bounds)
    if destination.exists():
        raise FileExistsError(f"Choose a new snapshot path: {destination}")
    endpoint = os.getenv("BIZSPOT_OVERPASS_URL", DEFAULT_ENDPOINT)
    payload = await retrieve(endpoint, query)
    retrieved = datetime.now(UTC)
    dataset = normalize(payload, retrieved, endpoint, "snapshot", bounds)
    if not dataset.points:
        raise ValueError("The query yielded no normalized observations")
    snapshot = Snapshot(
        retrieved_at=retrieved,
        payload=payload,
        provider_url=dataset.source.provider_url,
        query_sha256=hashlib.sha256(query.encode()).hexdigest(),
    )
    with destination.open("x", encoding="utf-8") as stream:
        stream.write(snapshot.model_dump_json(exclude_none=True))
        stream.write("\n")
    print(f"Saved {len(dataset.points)} normalized records' source data to {destination}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    parser.add_argument("--location-id", type=int, default=KALYAN_ID)
    args = parser.parse_args()
    asyncio.run(capture(args.path, args.location_id))
