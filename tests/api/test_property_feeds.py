import asyncio
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from bizspot import main
from bizspot.locations import get_location
from bizspot.property_feeds import (
    FeedBatch,
    PartnerRegistration,
    SourceUnavailable,
    active_sources,
    disable_source,
    import_batch,
    register_source,
)
from bizspot.property_listings import PropertyStore, PropertySubmission, property_store
from bizspot.property_provenance import INDIA_TIME, FieldCheck
from bizspot.scoring import score
from bizspot.staff import StaffStore

PARTNER_KEY = "qa-partner"
ACTOR = "operator-qa"
REGISTERED_URL = "https://broker.example.com/about"
BASE_PROPERTY = {
    "external_id": "unit-12",
    "address": "Unit 12, Test Commercial Lane, Pune",
    "postal_code": "411005",
    "latitude": 18.5204,
    "longitude": 73.8567,
    "monthly_rent_inr": 24000,
    "size_sqft": 450,
    "availability": "available",
    "source_url": "https://broker.example.com/properties/unit-12",
    "authorized": True,
}
PASSWORD = "Synthetic partner QA passphrase"


def register(path):
    register_source(
        path,
        PartnerRegistration(
            source_key=PARTNER_KEY,
            source_name="Sample QA brokerage",
            attribution_url=REGISTERED_URL,
            authorization_reference="Private synthetic permission record Q001.",
        ),
    )


def report_time(hours=2):
    return datetime.now(UTC) - timedelta(hours=hours)


def listing(when=None, **updates):
    return {**BASE_PROPERTY, "source_updated_at": (when or report_time()).isoformat(), **updates}


def payload(*rows):
    return FeedBatch(source_key=PARTNER_KEY, listings=list(rows))


def area_analysis():
    return score("cafe", None, get_location(1259229))


def check_date():
    return datetime.now(INDIA_TIME).date()


def verify(store, listing_id, **updates):
    values = {"checked_on": check_date(), "method": "site_visit", "asking_rent_inr": 24000}
    values.update(updates)
    store.review(
        listing_id,
        "verify",
        "Confirmed asking rent and vacancy with the unit owner.",
        availability="available",
        reviewer=ACTOR,
        field_check=FieldCheck(**values),
    )


def test_partner_import_is_dated_deduplicated_and_requires_a_field_check(tmp_path):
    path = tmp_path / "property.sqlite3"
    register(path)
    store = PropertyStore(path)
    batch = payload(listing())
    [created] = import_batch(path, batch, ACTOR).rows
    assert created.outcome == "created" and created.listing_id
    [replay] = import_batch(path, batch, ACTOR).rows
    assert replay.outcome == "unchanged" and replay.listing_id == created.listing_id
    assert len(store.queue("pending")) == 1
    assert store.public(area_analysis()) == []
    feed = store.show(created.listing_id)["feed"]
    assert feed["source_name"] == "Sample QA brokerage"
    assert feed["imported_by"] == ACTOR and "authorization_reference" not in feed

    with pytest.raises(ValueError, match="Record the check date"):
        store.review(created.listing_id, "verify", "Missing check fields.")
    with pytest.raises(ValueError, match="differs from the listing"):
        verify(store, created.listing_id, asking_rent_inr=25000)
    with pytest.raises(ValueError, match="past 30 days"):
        verify(store, created.listing_id, checked_on=check_date() - timedelta(days=31))
    verify(store, created.listing_id)
    [public] = store.public(area_analysis())
    assert public.partner_name == "Sample QA brokerage"
    assert str(public.partner_url) == REGISTERED_URL
    assert public.field_checked_on == check_date() and public.field_check_method == "site_visit"
    assert public.source_updated_at == batch.listings[0].source_updated_at
    assert public.monthly_rent_inr == 24000
    assert "authorization_reference" not in public.model_dump()
    [review] = store.show(created.listing_id)["reviews"]
    assert review["checked_rent_inr"] == 24000 and review["checked_availability"] == "available"


def test_feed_revisions_withdraw_old_prices_only_after_a_valid_replacement(tmp_path):
    path = tmp_path / "property.sqlite3"
    register(path)
    store = PropertyStore(path)
    when = report_time()
    [first] = import_batch(path, payload(listing(when)), ACTOR).rows
    assert first.listing_id
    verify(store, first.listing_id)
    [older] = import_batch(path, payload(listing(when - timedelta(days=1))), ACTOR).rows
    [same_time] = import_batch(path, payload(listing(when, monthly_rent_inr=25000)), ACTOR).rows
    assert (older.outcome, same_time.outcome) == ("older", "conflict")
    assert store.public(area_analysis())[0].id == first.listing_id
    blocked_address = "Unit 20, Test Commercial Lane, Pune"
    from bizspot.property_listings import PropertySubmission

    manual = {k: v for k, v in BASE_PROPERTY.items() if k != "external_id"}
    store.submit(PropertySubmission(**{**manual, "address": blocked_address}, analysis_id="b" * 32))
    newer = when + timedelta(minutes=1)
    [collision] = import_batch(path, payload(listing(newer, address=blocked_address)), ACTOR).rows
    assert collision.outcome == "conflict"
    assert store.show(first.listing_id)["listing"]["status"] == "verified"
    assert store.public(area_analysis())[0].id == first.listing_id

    [revision] = import_batch(path, payload(listing(newer, monthly_rent_inr=25000)), ACTOR).rows
    assert revision.outcome == "revised" and revision.listing_id != first.listing_id
    before = store.show(first.listing_id)
    assert before["listing"]["status"] == "withdrawn"
    assert before["reviews"][-1]["action"] == "withdraw"
    assert not store.public(area_analysis())
    verify(store, revision.listing_id, asking_rent_inr=25000)
    assert store.public(area_analysis())[0].monthly_rent_inr == 25000
    [old_replay] = import_batch(path, payload(listing(when)), ACTOR).rows
    assert old_replay.outcome == "older"


def test_invalid_partner_batches_do_not_stage_partial_data_and_disabled_sources_hide_records(
    tmp_path,
):
    path = tmp_path / "property.sqlite3"
    with pytest.raises(SourceUnavailable):
        import_batch(path, payload(listing()), ACTOR)
    register(path)
    assert active_sources(path)[0].source_key == PARTNER_KEY
    store = PropertyStore(path)
    for bad in (
        {"source_url": "https://example.net/listing"},
        {"source_updated_at": (datetime.now(UTC) + timedelta(days=1)).isoformat()},
        {"longitude": 0, "latitude": 0},
    ):
        with pytest.raises(ValueError, match="Listing other"):
            import_batch(path, payload(listing(), listing(external_id="other", **bad)), ACTOR)
        assert store.queue("pending") == []
    with pytest.raises(ValueError, match="only once"):
        payload(listing(), listing())
    [created] = import_batch(path, payload(listing()), ACTOR).rows
    verify(store, created.listing_id)
    # A newer staff review does not keep an old field check visible.
    future = datetime.now(UTC) + timedelta(days=31)
    assert store.public(area_analysis(), now=future) == []
    assert len(store.public(area_analysis())) == 1
    [pending] = import_batch(
        path,
        payload(listing(external_id="unit-13", address="Unit 13, Test Commercial Lane, Pune")),
        ACTOR,
    ).rows
    disable_source(path, PARTNER_KEY)
    assert active_sources(path) == []
    assert store.public(area_analysis()) == []
    assert store.queue("pending") == []
    for row in (created, pending):
        details = store.show(row.listing_id)
        assert details["listing"]["status"] == "withdrawn"
        assert details["reviews"][-1]["action"] == "withdraw"
    with pytest.raises(SourceUnavailable):
        import_batch(path, payload(listing()), ACTOR)
    with pytest.raises(ValueError, match="withdrawn"):
        verify(store, created.listing_id)
    submitted = store.submit(
        PropertySubmission.model_validate(
            {
                **{key: value for key, value in BASE_PROPERTY.items() if key != "external_id"},
                "source_url": "https://owner.example.com/unit-12",
                "analysis_id": "a" * 32,
            }
        )
    )
    assert submitted.status == "pending"


def test_public_visibility_expires_when_the_field_check_is_stale(tmp_path):
    path = tmp_path / "properties.sqlite3"
    register(path)
    store = PropertyStore(path)
    reported = datetime.now(UTC) - timedelta(days=21)
    batch = payload(listing(reported))
    [created] = import_batch(path, batch, ACTOR).rows
    verify(store, created.listing_id, checked_on=check_date() - timedelta(days=20))
    assert len(store.public(area_analysis())) == 1
    recent_review = datetime.now(UTC) + timedelta(days=11)
    assert store.public(area_analysis(), now=recent_review) == []


def test_staff_import_and_review_use_account_origin_and_public_projection(tmp_path, monkeypatch):
    path = tmp_path / "property.sqlite3"
    monkeypatch.setenv("BIZSPOT_PROPERTY_DB", str(path))
    monkeypatch.delenv("BIZSPOT_STAFF_ORIGIN", raising=False)
    register(path)
    StaffStore(path).provision(ACTOR, PASSWORD)
    origin = {"Origin": "http://localhost:3000"}
    batch = payload(listing()).model_dump(mode="json")
    root = "/v1/staff"

    async def exercise():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=main.app),
            base_url="http://testserver",
        ) as client:
            assert (await client.get(root + "/property-sources")).status_code == 401
            assert (
                await client.post(root + "/property-feeds/import", headers=origin, json=batch)
            ).status_code == 401
            login = await client.post(
                root + "/session", headers=origin, json={"username": ACTOR, "password": PASSWORD}
            )
            assert login.status_code == 200
            sources = await client.get(root + "/property-sources")
            assert sources.json()[0]["source_key"] == PARTNER_KEY
            assert "authorization_reference" not in sources.text
            endpoint = root + "/property-feeds/import"
            assert (await client.post(endpoint, json=batch)).status_code == 403
            report = await client.post(endpoint, json=batch, headers=origin)
            assert report.status_code == 200 and report.headers["Cache-Control"] == "no-store"
            row = report.json()["rows"][0]
            assert row["outcome"] == "created"
            link = f"{root}/properties/{row['listing_id']}"
            assert (await client.get(link)).json()["feed"]["imported_by"] == ACTOR
            review = {
                "action": "verify",
                "note": "Inspected the unit and dated terms.",
                "availability": "available",
                "expected_status": "pending",
                "expected_reviewed_at": None,
            }
            assert (
                await client.post(link + "/review", json=review, headers=origin)
            ).status_code == 422
            review["field_check"] = {
                "checked_on": check_date().isoformat(),
                "asking_rent_inr": 24000,
                "method": "owner_confirmation",
            }
            response = await client.post(link + "/review", json=review, headers=origin)
            assert response.status_code == 200
            assert response.json()["reviews"][0]["reviewer"] == ACTOR

    asyncio.run(exercise())
    [published] = property_store(path).public(area_analysis())
    assert published.field_check_method == "owner_confirmation"
