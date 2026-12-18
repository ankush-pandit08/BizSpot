import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot.pilot_preflight import (
    PreflightError,
    _check_snapshot_suite,
    check_deployment,
    validate_origin,
)

ORIGIN = "https://pilot.example"
COOKIE = '__Host-bizspot-staff=""; HttpOnly; Max-Age=0; Path=/; SameSite=strict; Secure'
DATA_DATE = (datetime.now(UTC) - timedelta(hours=1)).isoformat()
STALE_DATE = (datetime.now(UTC) - timedelta(days=8)).isoformat()
FUTURE_DATE = (datetime.now(UTC) + timedelta(hours=1)).isoformat()
REFERENCE = "a" * 32


def run_preflight(
    *,
    cookie=COOKIE,
    question_status=200,
    cache="no-store",
    dated=True,
    dataset_timestamp=DATA_DATE,
    citation_date=None,
    score=72,
    analysis_location_id=1259229,
    expected_status="complete",
    result_status="complete",
):
    def respond(request):
        path = request.url.path
        headers = {"Cache-Control": cache}
        if path in {"/discover", "/staff"}:
            return httpx.Response(
                200, text="<main>BizSpot</main>", headers={"Content-Type": "text/html"}
            )
        if path.endswith("/session"):
            assert "cookie" not in request.headers
            if request.method == "DELETE":
                origin = request.headers["origin"]
                if origin == "null":
                    return httpx.Response(403, headers=headers)
                assert origin == ORIGIN
                return httpx.Response(200, headers={**headers, "Set-Cookie": cookie})
            return httpx.Response(200, json={"enabled": True, "username": None}, headers=headers)
        if path.endswith(("/properties", "/property-sources")):
            return httpx.Response(401, headers=headers)
        if path.endswith("/analysis"):
            assert b'"location_id":1259229' in request.content
            source = (
                {"dataset_timestamp": dataset_timestamp, "state": "snapshot"} if dated else None
            )
            return httpx.Response(
                200,
                json={
                    "status": result_status,
                    "location": {"id": analysis_location_id},
                    "category": "cafe",
                    "analysis_id": REFERENCE,
                    "source": source,
                    "areas": [{"suitability": score}],
                },
            )
        assert REFERENCE.encode() in request.content
        if path.endswith("/analysis-questions"):
            return httpx.Response(
                question_status,
                json={
                    "status": "answered" if result_status == "complete" else "insufficient",
                    "source": {"dataset_timestamp": citation_date or dataset_timestamp},
                },
            )
        assert path.endswith("/property-listings/search")
        return httpx.Response(200, json=[])

    with httpx.Client(base_url=ORIGIN, transport=httpx.MockTransport(respond)) as client:
        return check_deployment(client, ORIGIN, 1259229, "cafe", expected_status)


def test_preflight_checks_staff_ingress_and_dated_analysis_without_credentials():
    assert len(run_preflight()) == 3


def test_preflight_accepts_dated_unranked_evidence_past_the_ranking_cutoff():
    assert (
        len(
            run_preflight(
                expected_status="limited",
                result_status="limited",
                score=None,
                dataset_timestamp=STALE_DATE,
            )
        )
        == 3
    )


@pytest.mark.parametrize(
    ("override", "message"),
    [
        ({"cookie": COOKIE.replace("; Secure", "")}, "cookie attributes"),
        ({"cache": "public, max-age=600"}, "Cache-Control"),
        ({"question_status": 404}, "BIZSPOT_ANALYSIS_DB"),
        ({"dated": False}, "dated evidence"),
        ({"dataset_timestamp": "just now"}, "valid timestamp"),
        ({"dataset_timestamp": "2026-12-09T00:00:00"}, "needs a timezone"),
        ({"dataset_timestamp": FUTURE_DATE}, "too far in the future"),
        ({"dataset_timestamp": STALE_DATE}, "evidence is stale"),
        ({"score": 101}, "whole numbers from 0 to 100"),
        ({"score": True}, "whole numbers from 0 to 100"),
        (
            {"expected_status": "limited", "result_status": "limited"},
            "matching grid rankings",
        ),
        ({"citation_date": "2026-12-02T00:00:00Z"}, "same dated analysis"),
        ({"score": None}, "matching grid rankings"),
        ({"analysis_location_id": 1268403}, "different location or category"),
    ],
)
def test_preflight_rejects_a_broken_pilot_prerequisite(override, message):
    with pytest.raises(PreflightError, match=message):
        run_preflight(**override)


def test_preflight_requires_https_except_on_explicit_loopback_rehearsals():
    assert validate_origin(ORIGIN + "/", False) == ORIGIN
    assert validate_origin("http://127.0.0.1:3000", True) == "http://127.0.0.1:3000"
    for origin, local in (
        ("http://127.0.0.1:3000", False),
        ("http://pilot.example", True),
        (ORIGIN, True),
        (ORIGIN + "/staff", False),
        ("https://secret@pilot.example", False),
    ):
        with pytest.raises(PreflightError):
            validate_origin(origin, local)


@pytest.mark.parametrize(
    ("failure_at", "changes", "message"),
    [
        (None, {}, None),
        (0, {"source": {"state": "live", "dataset_timestamp": DATA_DATE}}, "requires bundled"),
        (1, {"business_profile": None}, "Pune bakery.*requested business criteria"),
        (2, {"nearby_radius_km": 5}, "Nearby Pune cafe.*requested centre and radius"),
        (2, {"areas": [{"distance_m": 3001, "suitability": 72}]}, "needs valid distances"),
        (3, {"ranking_limit": "stale_evidence"}, "Kalimpong cafe.*dated empty sample"),
    ],
)
def test_snapshot_suite_checks_each_mode_and_cited_follow_up(failure_at, changes, message):
    payloads = (
        {"location_id": 1259229, "category": "cafe"},
        {
            "location_id": 1259229,
            "business_profile": {
                "name": "Bakery",
                "competitor_tags": [{"key": "shop", "value": "bakery"}],
                "customer_places": ["campus", "school", "office"],
            },
        },
        {
            "category": "cafe",
            "nearby": {"latitude": 18.5204, "longitude": 73.8567, "radius_km": 3},
        },
        {"location_id": 1268403, "category": "cafe"},
    )
    analyzed = []
    questions = []
    searches = []

    def respond(request):
        path = request.url.path
        body = json.loads(request.content)
        if path.endswith("/analysis"):
            index = len(analyzed)
            assert body == payloads[index]
            analyzed.append(body)
            nearby = body.get("nearby") is not None
            empty = index == 3
            result = {
                "location": {
                    "id": body.get("location_id"),
                    "center": [73.8567, 18.5204],
                },
                "category": body.get("category", "custom"),
                "business_profile": body.get("business_profile"),
                "nearby_radius_km": 3 if nearby else None,
                "ranking_limit": "empty_sample" if empty else None,
                "status": "limited" if empty else "complete",
                "source": {
                    "state": "snapshot",
                    "dataset_timestamp": DATA_DATE,
                    "sample_size": 0 if empty else 10,
                },
                "areas": [
                    {"suitability": None if empty else 72, "distance_m": 256 if nearby else None}
                ],
                "analysis_id": f"{index + 1:032x}",
            }
            if index == failure_at:
                result.update(changes)
            return httpx.Response(200, json=result)

        reference = f"{len(analyzed):032x}"
        if path.endswith("/analysis-questions"):
            assert body == {"analysis_id": reference, "topic": "top"}
            questions.append(reference)
            return httpx.Response(
                200,
                json={
                    "status": "insufficient" if len(analyzed) == 4 else "answered",
                    "source": {"dataset_timestamp": DATA_DATE},
                },
            )
        assert path.endswith("/property-listings/search")
        assert body == {"analysis_id": reference}
        searches.append(reference)
        return httpx.Response(200, json=[])

    with httpx.Client(base_url=ORIGIN, transport=httpx.MockTransport(respond)) as client:
        if message:
            with pytest.raises(PreflightError, match=message):
                _check_snapshot_suite(client)
            assert len(analyzed) == failure_at + 1
            assert len(questions) == len(searches) == failure_at
        else:
            checks = _check_snapshot_suite(client)
            assert len(checks) == len(analyzed) == len(questions) == len(searches) == 4
            assert "empty sample dated" in checks[-1]
