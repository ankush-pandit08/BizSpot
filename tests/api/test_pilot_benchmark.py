import json
from collections import Counter
from datetime import UTC, datetime, timedelta
from itertools import count
from threading import Lock

import httpx
import pytest

from bizspot.pilot_benchmark import build_report, measure_journeys
from bizspot.pilot_preflight import JourneySample, PreflightError

DATE = (datetime.now(UTC) - timedelta(hours=1)).isoformat()


@pytest.mark.parametrize(
    ("status", "suitability", "answer"),
    [
        ("complete", 75, "answered"),
        ("limited", None, "insufficient"),
    ],
)
def test_journeys_validate_ranked_and_unranked_evidence_and_keep_references_separate(
    status, suitability, answer
):
    counter = count()
    requests = Counter()
    lock = Lock()

    def respond(request):
        path = request.url.path
        body = json.loads(request.content)
        with lock:
            if path.endswith("/analysis"):
                assert body == {"location_id": 1259229, "category": "cafe"}
                reference = f"{next(counter):032x}"
                requests[(reference, path)] += 1
                return httpx.Response(
                    200,
                    json={
                        "analysis_id": reference,
                        "status": status,
                        "location": {"id": 1259229},
                        "category": "cafe",
                        "areas": [{"suitability": suitability}],
                        "source": {"dataset_timestamp": DATE, "state": "snapshot"},
                    },
                )
            reference = body["analysis_id"]
            assert requests[(reference, "/api/v1/analysis")] == 1
            requests[(reference, path)] += 1
        if path.endswith("/analysis-questions"):
            assert body["topic"] == "top"
            return httpx.Response(
                200, json={"status": answer, "source": {"dataset_timestamp": DATE}}
            )
        assert path.endswith("/property-listings/search")
        return httpx.Response(200, json=[])

    with httpx.Client(
        base_url="https://example.com", transport=httpx.MockTransport(respond)
    ) as client:
        results = measure_journeys(
            client,
            location_id=1259229,
            category="cafe",
            expected_status=status,
            samples=4,
            concurrency=2,
        )
    assert len(results) == 4
    assert len(requests) == (4 + 1) * 3
    assert set(requests.values()) == {1}
    report = build_report(results, None)
    assert report["evidence"] == [{"state": "snapshot", "dataset_timestamp": DATE}]
    assert set(report["timings_ms"]) == {
        "analysis",
        "question",
        "property_search",
        "journey",
    }
    assert report["passed"]


def test_report_checks_nearest_rank_p95_against_an_optional_budget():
    results = [
        JourneySample(
            timings_ms={"journey": number},
            analysis_bytes=100 + number,
            source_state="snapshot",
            dataset_timestamp=DATE,
        )
        for number in range(1, 21)
    ]
    report = build_report(results, 18)
    assert report["timings_ms"]["journey"] == {"p50": 10.5, "p95": 19.0, "max": 20.0}
    assert report["largest_analysis_bytes"] == 120
    assert report["passed"] is False
    assert build_report(results, 19)["passed"] is True


def test_benchmark_rejects_unbounded_requests_before_network_access():
    def fail(_request):
        pytest.fail("A request was sent before validating the workload.")

    with httpx.Client(
        base_url="https://example.com", transport=httpx.MockTransport(fail)
    ) as client:
        with pytest.raises(PreflightError, match="24 samples"):
            measure_journeys(
                client,
                location_id=1259229,
                category="cafe",
                expected_status="complete",
                samples=25,
                concurrency=2,
            )
        with pytest.raises(PreflightError, match="within the sample count"):
            measure_journeys(
                client,
                location_id=1259229,
                category="cafe",
                expected_status="complete",
                samples=2,
                concurrency=3,
            )
