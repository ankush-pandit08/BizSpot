"""Measure a bounded set of public BizSpot analysis journeys through the web origin."""

import argparse
import json
import math
from concurrent.futures import ThreadPoolExecutor, as_completed
from functools import partial
from statistics import median

import httpx

from .pilot_preflight import JourneySample, PreflightError, check_analysis_journey, validate_origin


def measure_journeys(
    client: httpx.Client,
    *,
    location_id: int,
    category: str,
    expected_status: str,
    samples: int,
    concurrency: int,
) -> list[JourneySample]:
    if not (2 <= samples <= 24 and 1 <= concurrency <= min(samples, 4)):
        raise PreflightError(
            "Use 2–24 samples and 1–4 concurrent journeys, within the sample count."
        )
    journey = partial(check_analysis_journey, client, location_id, category, expected_status)
    journey()  # Warm up the HTTP path and validate the target before scheduling the batch.
    with ThreadPoolExecutor(max_workers=concurrency) as executor:
        pending = [executor.submit(journey) for _ in range(samples)]
        try:
            return [future.result() for future in as_completed(pending)]
        finally:
            for future in pending:
                future.cancel()


def percentiles(values: list[float]) -> dict[str, float]:
    ordered = sorted(values)
    return {
        "p50": median(ordered),
        "p95": ordered[math.ceil(len(ordered) * 0.95) - 1],
        "max": ordered[-1],
    }


def build_report(results: list[JourneySample], max_journey_p95_ms: float | None) -> dict:
    timings = {
        stage: percentiles([sample.timings_ms[stage] for sample in results])
        for stage in results[0].timings_ms
    }
    evidence = sorted({(sample.source_state, sample.dataset_timestamp) for sample in results})
    return {
        "timings_ms": {
            stage: {key: round(value, 2) for key, value in values.items()}
            for stage, values in timings.items()
        },
        "largest_analysis_bytes": max(sample.analysis_bytes for sample in results),
        "evidence": [{"state": state, "dataset_timestamp": date} for state, date in evidence],
        "max_journey_p95_ms": max_journey_p95_ms,
        "passed": (max_journey_p95_ms is None or timings["journey"]["p95"] <= max_journey_p95_ms),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="BizSpot web origin")
    parser.add_argument("--local", action="store_true", help="Allow an explicit loopback rehearsal")
    parser.add_argument(
        "--location-id", type=int, default=1259229, help="GeoNames ID (default: Pune)"
    )
    parser.add_argument("--category", choices=("cafe", "pharmacy", "grocery"), default="cafe")
    parser.add_argument("--expect", choices=("complete", "limited"), default="complete")
    parser.add_argument("--samples", type=int, default=12)
    parser.add_argument("--concurrency", type=int, default=2)
    parser.add_argument("--max-journey-p95-ms", type=float)
    args = parser.parse_args()
    if args.max_journey_p95_ms is not None and (
        not math.isfinite(args.max_journey_p95_ms) or args.max_journey_p95_ms <= 0
    ):
        parser.error("Supply a finite, positive p95 target in milliseconds.")
    try:
        origin = validate_origin(args.origin, args.local)
        with httpx.Client(base_url=origin, timeout=30, follow_redirects=False) as client:
            results = measure_journeys(
                client,
                location_id=args.location_id,
                category=args.category,
                expected_status=args.expect,
                samples=args.samples,
                concurrency=args.concurrency,
            )
    except PreflightError as error:
        parser.exit(1, f"Pilot benchmark failed. {error}\n")
    report = build_report(results, args.max_journey_p95_ms)
    print(
        json.dumps(
            {
                "origin": origin,
                "location_id": args.location_id,
                "category": args.category,
                "expected_status": args.expect,
                "samples": len(results),
                "concurrency": args.concurrency,
                **report,
            },
            indent=2,
        )
    )
    if not report["passed"]:
        parser.exit(1, "Pilot benchmark exceeded the requested journey p95.\n")


if __name__ == "__main__":
    main()
