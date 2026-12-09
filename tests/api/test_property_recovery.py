import sqlite3
from contextlib import closing
from datetime import UTC, datetime, timedelta

import pytest

from bizspot.property_feeds import FeedBatch, PartnerRegistration, import_batch, register_source
from bizspot.property_listings import PropertyStore
from bizspot.property_provenance import INDIA_TIME, FieldCheck
from bizspot.property_recovery import copy_store
from bizspot.staff import StaffStore

PASSWORD = "Synthetic recovery test password"
REVIEWER = "recovery-reviewer"


def test_recovery_copies_committed_wal_records_staff_and_partner_history_without_sessions(tmp_path):
    live = tmp_path / "properties.sqlite3"
    backup = tmp_path / "backup.sqlite3"
    restored = tmp_path / "restored.sqlite3"
    store = PropertyStore(live)
    staff = StaffStore(live)
    staff.provision(REVIEWER, PASSWORD)
    register_source(
        live,
        PartnerRegistration(
            source_key="partner",
            source_name="Synthetic Recovery Partner",
            attribution_url="https://broker.example.com",
            authorization_reference="Synthetic testing evidence only.",
        ),
    )
    with closing(sqlite3.connect(live)) as reader, closing(sqlite3.connect(live)) as writer:
        assert reader.execute("PRAGMA journal_mode = WAL").fetchone() == ("wal",)
        reader.execute("BEGIN")
        reader.execute("SELECT COUNT(*) FROM property_listings").fetchone()
        unit = FeedBatch.model_validate(
            {
                "source_key": "partner",
                "listings": [
                    {
                        "external_id": "unit-12",
                        "source_updated_at": (datetime.now(UTC) - timedelta(minutes=2)).isoformat(),
                        "address": "Synthetic Unit 12, Pune",
                        "postal_code": "411005",
                        "latitude": 18.5204,
                        "longitude": 73.8567,
                        "monthly_rent_inr": 25000,
                        "size_sqft": 500,
                        "availability": "available",
                        "source_url": "https://broker.example.com/unit-12",
                        "authorized": True,
                    }
                ],
            }
        )
        [row] = import_batch(live, unit, REVIEWER).rows
        store.review(
            row.listing_id,
            "verify",
            "Synthetic check for recovery verification.",
            availability="available",
            reviewer=REVIEWER,
            field_check=FieldCheck(
                checked_on=datetime.now(INDIA_TIME).date(),
                method="site_visit",
                asking_rent_inr=25000,
            ),
        )
        token = staff.sign_in(REVIEWER, PASSWORD, None)
        assert token and (tmp_path / "properties.sqlite3-wal").stat().st_size > 0
        writer.execute("UPDATE property_listings SET monthly_rent_inr = 50000")
        copy_store(live, backup)
        writer.rollback()

    assert staff.username(token) == REVIEWER
    assert StaffStore(backup).username(token) is None
    with closing(sqlite3.connect(backup)) as connection, connection:
        connection.execute(
            "INSERT INTO staff_sessions VALUES (?, ?, ?)",
            ("older-backup-token-hash", REVIEWER, 9999999999),
        )
    copy_store(backup, restored)
    with closing(sqlite3.connect(restored)) as connection:
        assert connection.execute("SELECT COUNT(*) FROM staff_sessions").fetchone() == (0,)
    recovered = PropertyStore(restored).show(row.listing_id)
    assert recovered["listing"]["monthly_rent_inr"] == 25000
    assert recovered["feed"]["external_id"] == "unit-12"
    assert recovered["reviews"][0]["reviewer"] == REVIEWER
    assert recovered["reviews"][0]["checked_rent_inr"] == 25000
    assert StaffStore(restored).sign_in(REVIEWER, PASSWORD, None)


def test_recovery_protects_existing_files_and_rejects_an_unrelated_database(tmp_path):
    source = tmp_path / "source.sqlite3"
    unrelated = tmp_path / "unrelated.sqlite3"
    destination = tmp_path / "output.sqlite3"
    PropertyStore(source)
    with closing(sqlite3.connect(unrelated)) as connection:
        connection.execute("CREATE TABLE unrelated (value TEXT)")
    with pytest.raises(ValueError, match="initialized BizSpot"):
        copy_store(unrelated, destination)
    assert not destination.exists()
    assert not list(tmp_path.glob(".bizspot-copy-*"))
    destination.write_bytes(b"keep this")
    with pytest.raises(ValueError, match="new destination"):
        copy_store(source, destination)
    assert destination.read_bytes() == b"keep this"
    dest_with_sidecar = tmp_path / "sidecar.sqlite3"
    (tmp_path / "sidecar.sqlite3-wal").touch()
    with pytest.raises(ValueError, match="new destination"):
        copy_store(source, dest_with_sidecar)
    assert not dest_with_sidecar.exists()


def test_recovery_rejects_broken_references_without_publishing_a_copy(tmp_path):
    source = tmp_path / "bad.sqlite3"
    destination = tmp_path / "output.sqlite3"
    PropertyStore(source)
    with closing(sqlite3.connect(source)) as connection, connection:
        connection.execute(
            """
            INSERT INTO property_reviews (listing_id, action, note, reviewed_at)
            VALUES ('missing', 'verify', 'bad', '2026-12-08')
            """
        )
    with pytest.raises(ValueError, match="broken database references"):
        copy_store(source, destination)
    assert not destination.exists()
