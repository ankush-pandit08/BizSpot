import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot import main
from bizspot.analysis_context import AnalysisContext
from bizspot.models import NearbySearch
from bizspot.property_listings import PropertyStore, PropertySubmission
from bizspot.scoring import score

QA_PROPERTY = {
    "address": "Shop 12, Test Market Road, Pune",
    "postal_code": "411005",
    "longitude": 73.8567,
    "latitude": 18.5204,
    "monthly_rent_inr": 24_000,
    "deposit_inr": 48_000,
    "size_sqft": 450,
    "availability": "available",
    "source_url": "https://example.com/listing/source",
    "photo_url": "https://example.com/listing/photo.jpg",
    "verification_note": "Private QA verification note.",
    "contact": "commercial@example.com",
    "share_contact": True,
    "authorized": True,
}


def test_property_stays_private_until_review_and_disappears_on_withdrawal(tmp_path, monkeypatch):
    db = tmp_path / "property.sqlite3"
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(db))
    monkeypatch.setattr(main, "analysis_context", AnalysisContext())

    class NoMapEvidence:
        async def fetch(self, _):
            return None

    monkeypatch.setattr(main, "provider", NoMapEvidence())

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app),
            base_url="http://testserver",
        ) as client:
            analysis = await client.post(
                "/v1/analysis", json={"location_id": 1259229, "category": "cafe"}
            )
            scope = {"analysis_id": analysis.json()["analysis_id"]}
            payload = {**QA_PROPERTY, **scope}
            endpoint = "/v1/property-listings"

            async def search():
                response = await client.post(endpoint + "/search", json=scope)
                assert response.status_code == 200
                return response.json()

            assert await search() == []
            responses = await asyncio.gather(
                client.post(endpoint, json=payload),
                client.post(
                    endpoint, json={**payload, "address": " shop 12  TEST MARKET ROAD Pune "}
                ),
            )
            assert sorted(response.status_code for response in responses) == [201, 409]
            submission = next(
                response for response in responses if response.status_code == 201
            ).json()
            assert set(submission) == {"id", "status"} and submission["status"] == "pending"
            assert await search() == []

            operator = PropertyStore(db)
            assert operator.queue("pending")[0]["id"] == submission["id"]
            pending = operator.show(submission["id"])
            assert pending["listing"]["verification_note"] == QA_PROPERTY["verification_note"]
            assert pending["reviews"] == []
            assert (
                await client.post(endpoint + "/" + submission["id"] + "/verify")
            ).status_code == 404

            operator.review(
                submission["id"], "verify", "Operator confirmed the asking rent and vacancy."
            )
            [listing] = await search()
            assert listing["monthly_rent_inr"] == 24000 and listing["size_sqft"] == 450
            assert listing["public_contact"] == QA_PROPERTY["contact"]
            assert listing["source_url"] == QA_PROPERTY["source_url"]
            assert listing["photo_url"] == QA_PROPERTY["photo_url"]
            assert listing["reviewed_at"] and "verification_note" not in listing
            assert "share_contact" not in listing and "address_key" not in listing

            operator.review(submission["id"], "withdraw", "Unit is occupied as of the follow-up.")
            assert await search() == []
            assert [event["action"] for event in operator.show(submission["id"])["reviews"]] == [
                "verify",
                "withdraw",
            ]
            assert (await client.post(endpoint, json=payload)).status_code == 201

    asyncio.run(check())


def test_property_rejects_missing_consent_unsafe_links_and_scope_mismatch(tmp_path, monkeypatch):
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(tmp_path / "property.sqlite3"))
    context = AnalysisContext()
    monkeypatch.setattr(main, "analysis_context", context)
    from bizspot.locations import get_location

    result = context.remember(score("cafe", None, get_location(1259229)))

    async def check():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app),
            base_url="http://testserver",
        ) as client:
            body = {**QA_PROPERTY, "analysis_id": result.analysis_id}
            for changes in (
                {"authorized": False},
                {"authorized": 1},
                {"share_contact": False},
                {"source_url": "http://example.com/listing"},
                {"source_url": "https://user:credential@example.com/"},
                {"photo_url": "javascript:alert(1)"},
                {"longitude": 77.2, "latitude": 28.6},
                {"monthly_rent_inr": "24000"},
                {"status": "verified"},
            ):
                response = await client.post("/v1/property-listings", json={**body, **changes})
                assert response.status_code == 422
            response = await client.post(
                "/v1/property-listings/search", json={"analysis_id": "b" * 32}
            )
            assert response.status_code == 404

    asyncio.run(check())


def test_public_properties_respect_availability_recency_and_the_nearby_radius(tmp_path):
    store = PropertyStore(tmp_path / "property.sqlite3")
    nearby = NearbySearch(latitude=18.5204, longitude=73.8567, radius_km=1)
    analysis = score("cafe", None, search=nearby)

    def submission(**updates):
        return store.submit(
            PropertySubmission.model_validate(
                {
                    **QA_PROPERTY,
                    "analysis_id": "a" * 32,
                    "contact": None,
                    "share_contact": False,
                    **updates,
                }
            )
        )

    here = submission()
    future = submission(address="Shop 13, Test Market Road, Pune", availability="coming_soon")
    corner = submission(
        address="Shop 14, Test Market Road, Pune",
        latitude=nearby.latitude + 0.008,
        longitude=nearby.longitude + 0.008,
    )
    rejected = submission(address="Shop 15, Test Market Road, Pune")
    store.review(rejected.id, "reject", "Evidence link does not confirm the unit.")
    with pytest.raises(ValueError, match="Cannot verify"):
        store.review(rejected.id, "verify", "Attempt to reopen an already rejected record.")
    for receipt in (here, future, corner):
        store.review(receipt.id, "verify", "Area operator checked the listing and its evidence.")

    [listing] = store.public(analysis)
    assert listing.id == here.id and listing.public_contact is None
    assert store.public(analysis, now=datetime.now(UTC) + timedelta(days=31)) == []
    store.review(future.id, "verify", "Vacancy confirmed in a follow-up.", availability="available")
    assert {item.id for item in store.public(analysis)} == {here.id, future.id}
