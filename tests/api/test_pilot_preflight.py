from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot.pilot_preflight import PreflightError, check_deployment, validate_origin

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
