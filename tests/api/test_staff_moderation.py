import asyncio
import hashlib
import json
import sqlite3
from datetime import datetime, timedelta
from threading import BoundedSemaphore

import httpx

from bizspot import main, property_limits, staff
from bizspot.analysis_context import AnalysisContext
from bizspot.locations import get_location
from bizspot.property_listings import PropertyStore, PropertySubmission
from bizspot.scoring import score
from bizspot.staff import SESSION_AGE, StaffStore

PASSWORD = "Moderator QA fixture passphrase"
ORIGIN = "http://localhost:3000"
PROPERTY = {
    "analysis_id": "a" * 32,
    "address": "Unit 12, Synthetic Test Market, Pune",
    "postal_code": "411005",
    "latitude": 18.5204,
    "longitude": 73.8567,
    "monthly_rent_inr": 24000,
    "size_sqft": 450,
    "availability": "available",
    "source_url": "https://example.com/test-lease",
    "verification_note": "Private test evidence note",
    "authorized": True,
}
REVIEW = {
    "action": "verify",
    "note": "Confirmed unit, rent, current availability and consent.",
    "expected_status": "pending",
    "expected_reviewed_at": None,
}


def staff_client():
    return httpx.AsyncClient(
        transport=httpx.ASGITransport(app=main.app), base_url="http://testserver"
    )


def test_staff_sign_in_protects_records_and_attributes_reviews(tmp_path, monkeypatch):
    path = tmp_path / "property.sqlite3"
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(path))
    monkeypatch.delenv("BIZSPOT_STAFF_ORIGIN", raising=False)
    store = PropertyStore(path)
    listing = store.submit(PropertySubmission.model_validate(PROPERTY)).id
    StaffStore(path).provision("reviewer", PASSWORD)

    async def check():
        async with staff_client() as client:
            root = "/v1/staff"
            detail = f"{root}/properties/{listing}"
            endpoint = detail + "/review"
            headers = {"Origin": ORIGIN}
            anonymous = await client.get(detail)
            assert anonymous.status_code == 401 and anonymous.headers["Cache-Control"] == "no-store"
            assert "Private test" not in anonymous.text
            assert (await client.get(root + "/properties")).status_code == 401
            assert (await client.post(endpoint, json=REVIEW, headers=headers)).status_code == 401

            auth = {"username": " REVIEWER ", "password": PASSWORD}
            no_origin = await client.post(root + "/session", json=auth)
            assert no_origin.status_code == 403 and "set-cookie" not in no_origin.headers
            invalid = await client.post(
                root + "/session",
                json={
                    **auth,
                    "password": "invalid-password-that-must-not-be-reflected" * 5,
                },
                headers=headers,
            )
            assert invalid.status_code == 422
            assert "must-not-be-reflected" not in invalid.text
            logged_in = await client.post(root + "/session", json=auth, headers=headers)
            assert logged_in.json() == {"enabled": True, "username": "reviewer"}
            flags = logged_in.headers["Set-Cookie"].lower()
            assert "httponly" in flags and "samesite=strict" in flags and "domain=" not in flags
            token = client.cookies.get("bizspot_staff")
            assert len(token) == 43
            with sqlite3.connect(path) as connection:
                (digest,) = connection.execute("SELECT token_hash FROM staff_sessions").fetchone()
                assert digest == hashlib.sha256(token.encode()).hexdigest() and digest != token

            entry = await client.get(detail)
            assert entry.json()["listing"]["verification_note"] == PROPERTY["verification_note"]
            assert entry.headers["Cache-Control"] == "no-store"
            forbidden = await client.post(
                endpoint, json=REVIEW, headers={"Origin": "https://example.org"}
            )
            assert forbidden.status_code == 403
            assert store.show(listing)["listing"]["status"] == "pending"

            saved = await client.post(endpoint, json=REVIEW, headers=headers)
            assert saved.status_code == 200
            assert saved.json()["listing"]["status"] == "verified"
            assert saved.json()["reviews"][0]["reviewer"] == "reviewer"
            assert "address_key" not in saved.json()["listing"]
            stale = await client.post(endpoint, json=REVIEW, headers=headers)
            assert stale.status_code == 409 and "Reload" in stale.json()["detail"]
            assert len(store.show(listing)["reviews"]) == 1
            assert (await client.delete(root + "/session", headers=headers)).status_code == 200
            assert (
                await client.get(detail, headers={"Cookie": "bizspot_staff=" + token})
            ).status_code == 401

    asyncio.run(check())


def test_staff_sessions_expire_and_password_rotation_and_disable_revoke_them(tmp_path, monkeypatch):
    stamp = 10
    monkeypatch.setattr(staff, "time", lambda: stamp)
    path = tmp_path / "properties.sqlite3"
    store = StaffStore(path)
    store.provision("reviewer", PASSWORD)
    token = store.sign_in("reviewer", PASSWORD, None)
    assert StaffStore(path).username(token) == "reviewer"
    stamp += SESSION_AGE
    assert store.username(token) is None

    token = store.sign_in("reviewer", PASSWORD, None)
    store.provision("reviewer", PASSWORD + " replacement", replace=True)
    assert store.username(token) is None
    assert store.sign_in("reviewer", PASSWORD, None) is None
    token = store.sign_in("reviewer", PASSWORD + " replacement", None)
    store.disable("reviewer")
    assert token and not store.ready() and store.username(token) is None


def test_https_origin_sets_host_only_secure_session_cookie(tmp_path, monkeypatch):
    path = tmp_path / "property.sqlite3"
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(path))
    monkeypatch.setenv("BIZSPOT_STAFF_ORIGIN", "https://bizspot.example")
    StaffStore(path).provision("reviewer", PASSWORD)

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app), base_url="https://bizspot.example"
        ) as client:
            response = await client.post(
                "/v1/staff/session",
                headers={"Origin": "https://bizspot.example"},
                json={"username": "reviewer", "password": PASSWORD},
            )
            assert response.status_code == 200
            cookie = response.headers["Set-Cookie"]
            assert cookie.startswith("__Host-bizspot-staff=")
            assert "Secure" in cookie and "Path=/" in cookie and "Domain=" not in cookie
            assert (await client.get("/v1/staff/properties")).status_code == 200

    asyncio.run(check())


def assert_throttle_events(caplog, *, count, operation, scope, retry_after):
    events = [
        json.loads(record.getMessage())
        for record in caplog.records
        if record.name == property_limits.__name__
    ]
    assert len(events) == count
    for event in events:
        assert datetime.fromisoformat(event.pop("timestamp")).utcoffset() == timedelta(0)
        assert event == {
            "event": "bizspot_rate_limit",
            "operation": operation,
            "scope": scope,
            "retry_after_s": retry_after,
        }


def test_staff_repeated_attempts_use_peer_limits_even_with_forwarding_headers(
    tmp_path, monkeypatch, caplog
):
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(tmp_path / "property.sqlite3"))
    monkeypatch.delenv("BIZSPOT_STAFF_ORIGIN", raising=False)
    monkeypatch.setattr(property_limits, "time", lambda: 990)
    calls = 0

    def no_match(*_):
        nonlocal calls
        calls += 1

    monkeypatch.setattr(StaffStore, "sign_in", no_match)

    async def check():
        async with staff_client() as client:
            for index in range(6):
                response = await client.post(
                    "/v1/staff/session",
                    headers={"Origin": ORIGIN, "X-Forwarded-For": f"192.0.2.{index}"},
                    json={"username": "reviewer", "password": "bad QA fixture"},
                )
                assert response.status_code == (401 if index < 5 else 429)
            assert response.headers["Retry-After"] == "810"
            assert response.headers["Cache-Control"] == "no-store"

    asyncio.run(check())
    assert calls == 5
    assert_throttle_events(
        caplog, count=1, operation="staff_sign_in", scope="staff-client-account", retry_after=810
    )


def test_staff_capacity_is_reported_separately_from_fixed_window_limits(
    tmp_path, monkeypatch, caplog
):
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(tmp_path / "property.sqlite3"))
    monkeypatch.delenv("BIZSPOT_STAFF_ORIGIN", raising=False)
    monkeypatch.setattr(staff, "password_slots", BoundedSemaphore(0))

    async def check():
        async with staff_client() as client:
            response = await client.post(
                "/v1/staff/session",
                headers={"Origin": ORIGIN},
                json={"username": "capacity-reviewer", "password": PASSWORD},
            )
            assert response.status_code == 429
            assert response.headers["Retry-After"] == "5"
            assert response.headers["Cache-Control"] == "no-store"

    asyncio.run(check())
    assert_throttle_events(
        caplog, count=1, operation="staff_sign_in", scope="staff-password-capacity", retry_after=5
    )


def test_public_submission_limit_is_atomic_and_does_not_charge_reads(tmp_path, monkeypatch, caplog):
    path = tmp_path / "property.sqlite3"
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(path))
    monkeypatch.setattr(property_limits, "time", lambda: 990)
    context = AnalysisContext()
    analysis = context.remember(score("cafe", None, get_location(1259229)))
    monkeypatch.setattr(main, "analysis_context", context)

    async def check():
        async with staff_client() as client:
            body = {**PROPERTY, "analysis_id": analysis.analysis_id}
            replies = await asyncio.gather(
                *[
                    client.post(
                        "/v1/property-listings",
                        json={**body, "address": f"Unit {index}, Test Market, Pune"},
                    )
                    for index in range(7)
                ]
            )
            assert sorted(reply.status_code for reply in replies) == [201] * 5 + [429] * 2
            assert all(
                reply.headers["Retry-After"] == "810"
                for reply in replies
                if reply.status_code == 429
            )
            public = await client.post(
                "/v1/property-listings/search", json={"analysis_id": analysis.analysis_id}
            )
            assert public.status_code == 200 and public.json() == []

    asyncio.run(check())
    assert len(PropertyStore(path).queue("pending")) == 5
    assert_throttle_events(
        caplog,
        count=2,
        operation="property_submission",
        scope="submission-analysis",
        retry_after=810,
    )
