"""Store operator-reviewed commercial property submissions for the local pilot."""

import argparse
import json
import os
import sqlite3
import unicodedata
from contextlib import closing
from datetime import UTC, date, datetime, timedelta
from functools import lru_cache
from pathlib import Path
from typing import Literal
from uuid import uuid4

from pydantic import BaseModel, Field, HttpUrl, field_validator, model_validator

from .models import Analysis, Position, RequestModel
from .nearby import distance_metres, in_bounds
from .property_limits import SCHEMA as RATE_LIMIT_SCHEMA
from .property_provenance import FIELD_METHODS, INDIA_TIME, FieldCheck, FieldMethod
from .property_provenance import SCHEMA as PROVENANCE_SCHEMA

Availability = Literal["available", "coming_soon", "unavailable"]
ReviewStatus = Literal["pending", "verified", "rejected", "withdrawn"]
Action = Literal["verify", "reject", "withdraw"]
AVAILABILITY = ("available", "coming_soon", "unavailable")
REVIEW_MAX_AGE = timedelta(days=30)
PUBLIC_LIMIT = 20

SCHEMA = """
CREATE TABLE IF NOT EXISTS property_listings (
    id TEXT PRIMARY KEY,
    address TEXT NOT NULL,
    address_key TEXT NOT NULL,
    postal_code TEXT NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    monthly_rent_inr INTEGER NOT NULL,
    deposit_inr INTEGER,
    size_sqft INTEGER NOT NULL,
    availability TEXT NOT NULL CHECK (availability IN ('available', 'coming_soon', 'unavailable')),
    photo_url TEXT,
    source_url TEXT NOT NULL,
    verification_note TEXT,
    contact TEXT,
    share_contact INTEGER NOT NULL CHECK (share_contact IN (0, 1)),
    submitted_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'verified', 'rejected', 'withdrawn')),
    reviewed_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS active_property_address
    ON property_listings(postal_code, address_key)
    WHERE status IN ('pending', 'verified');
CREATE INDEX IF NOT EXISTS current_public_properties
    ON property_listings(reviewed_at)
    WHERE status = 'verified' AND availability = 'available';
CREATE TABLE IF NOT EXISTS property_reviews (
    id INTEGER PRIMARY KEY,
    listing_id TEXT NOT NULL REFERENCES property_listings(id),
    action TEXT NOT NULL,
    note TEXT NOT NULL,
    reviewed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS property_review_staff (
    review_id INTEGER PRIMARY KEY REFERENCES property_reviews(id),
    username TEXT NOT NULL
);
"""


class ListingScope(RequestModel):
    analysis_id: str = Field(pattern=r"^[0-9a-f]{32}$")


class PropertyFields(RequestModel):
    address: str = Field(min_length=8, max_length=240)
    postal_code: str = Field(pattern=r"^[1-9][0-9]{5}$")
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    monthly_rent_inr: int = Field(ge=1, le=10_000_000, strict=True)
    deposit_inr: int | None = Field(default=None, ge=0, le=50_000_000, strict=True)
    size_sqft: int = Field(ge=1, le=1_000_000, strict=True)
    availability: Availability
    source_url: HttpUrl
    photo_url: HttpUrl | None = None
    verification_note: str | None = Field(default=None, min_length=1, max_length=500)
    contact: str | None = Field(default=None, min_length=3, max_length=120)
    share_contact: bool = Field(default=False, strict=True)
    authorized: Literal[True]

    @property
    def position(self) -> Position:
        return (self.longitude, self.latitude)

    @field_validator("source_url", "photo_url")
    @classmethod
    def validate_public_link(cls, value: HttpUrl | None) -> HttpUrl | None:
        if value and (
            value.scheme != "https" or value.username is not None or value.password is not None
        ):
            raise ValueError("Use an HTTPS link without embedded credentials.")
        return value

    @field_validator("authorized", mode="before")
    @classmethod
    def require_authorization(cls, value: object) -> object:
        if value is not True:
            raise ValueError("Confirm that you have permission to share this listing.")
        return value

    @field_validator("address")
    @classmethod
    def require_address_text(cls, address: str) -> str:
        if not any(character.isalnum() for character in address):
            raise ValueError("Enter the full commercial property address.")
        return address

    @model_validator(mode="after")
    def validate_consent(self):
        if self.contact and not self.share_contact:
            raise ValueError("Confirm permission to share the business contact, or leave it blank.")
        if self.share_contact and not self.contact:
            raise ValueError("Add a business contact or clear the contact consent checkbox.")
        return self


class PropertySubmission(PropertyFields, ListingScope):
    pass


class SubmissionReceipt(BaseModel):
    id: str
    status: Literal["pending"] = "pending"


class VerifiedProperty(BaseModel):
    id: str
    address: str
    postal_code: str
    latitude: float
    longitude: float
    monthly_rent_inr: int
    deposit_inr: int | None
    size_sqft: int
    source_url: HttpUrl
    photo_url: HttpUrl | None
    public_contact: str | None
    reviewed_at: datetime
    partner_name: str | None = None
    partner_url: HttpUrl | None = None
    source_updated_at: datetime | None = None
    field_checked_on: date | None = None
    field_check_method: FieldMethod | None = None


def in_listing_scope(point: Position, analysis: Analysis) -> bool:
    if not in_bounds(point, analysis.bounds):
        return False
    return (
        analysis.nearby_radius_km is None
        or distance_metres(analysis.location.center, point) <= analysis.nearby_radius_km * 1000
    )


def property_database_path() -> Path:
    configured = os.environ.get("BIZSPOT_PROPERTY_DB")
    return Path(configured) if configured else Path(".bizspot") / "properties.sqlite3"


def _address_key(value: str) -> str:
    normalized = unicodedata.normalize("NFKC", value).casefold()
    # Keep combining marks used in Indian scripts. Ignore spacing and punctuation.
    return "".join(
        character for character in normalized if unicodedata.category(character)[0] in "LMN"
    )


class DuplicateProperty(ValueError):
    """An active submission already uses the same unit address."""


class ReviewConflict(ValueError):
    """The submission changed since it was opened."""


def connect_property_database(path: Path) -> sqlite3.Connection:
    connection = sqlite3.connect(path, timeout=5)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def insert_pending_property(
    connection: sqlite3.Connection, body: PropertyFields
) -> SubmissionReceipt:
    record = body.model_dump(mode="json", exclude={"analysis_id", "authorized"})
    record.update(
        id=uuid4().hex,
        address_key=_address_key(body.address),
        submitted_at=datetime.now(UTC).isoformat(),
    )
    try:
        connection.execute(
            """
            INSERT INTO property_listings (
                id, address, address_key, postal_code, latitude, longitude,
                monthly_rent_inr, deposit_inr, size_sqft, availability,
                source_url, photo_url, verification_note, contact, share_contact, submitted_at
            ) VALUES (
                :id, :address, :address_key, :postal_code, :latitude, :longitude,
                :monthly_rent_inr, :deposit_inr, :size_sqft, :availability,
                :source_url, :photo_url, :verification_note, :contact, :share_contact, :submitted_at
            )
            """,
            record,
        )
    except sqlite3.IntegrityError as error:
        if error.sqlite_errorcode == sqlite3.SQLITE_CONSTRAINT_UNIQUE:
            raise DuplicateProperty from error
        raise
    return SubmissionReceipt(id=record["id"])


def record_review(
    connection: sqlite3.Connection,
    id_: str,
    action: Action,
    note: str,
    timestamp: str,
    reviewer: str | None,
) -> int:
    record = connection.execute(
        "INSERT INTO property_reviews (listing_id, action, note, reviewed_at) VALUES (?, ?, ?, ?)",
        (id_, action, note, timestamp),
    )
    assert record.lastrowid is not None
    if reviewer is not None:
        connection.execute(
            "INSERT INTO property_review_staff (review_id, username) VALUES (?, ?)",
            (record.lastrowid, reviewer),
        )
    return record.lastrowid


class PropertyStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self._connect()) as connection:
            connection.executescript(SCHEMA + RATE_LIMIT_SCHEMA + PROVENANCE_SCHEMA)

    def _connect(self) -> sqlite3.Connection:
        return connect_property_database(self.path)

    def submit(self, body: PropertySubmission) -> SubmissionReceipt:
        with closing(self._connect()) as connection, connection:
            return insert_pending_property(connection, body)

    def public(self, analysis: Analysis, *, now: datetime | None = None) -> list[VerifiedProperty]:
        south, west, north, east = analysis.bounds
        now = now or datetime.now(UTC)
        cutoff = (now - REVIEW_MAX_AGE).isoformat()
        checked_cutoff = (now.astimezone(INDIA_TIME).date() - REVIEW_MAX_AGE).isoformat()
        result = []
        with closing(self._connect()) as connection:
            rows = connection.execute(
                """
                SELECT p.id, p.address, p.postal_code, p.latitude, p.longitude, p.monthly_rent_inr,
                       p.deposit_inr, p.size_sqft, p.source_url, p.photo_url, p.reviewed_at,
                       CASE WHEN p.share_contact THEN p.contact END AS public_contact,
                       source.source_name AS partner_name, source.attribution_url AS partner_url,
                       feed.source_updated_at, check_record.checked_on AS field_checked_on,
                       check_record.method AS field_check_method
                FROM property_listings AS p
                LEFT JOIN property_feed_records AS feed ON feed.listing_id = p.id
                LEFT JOIN property_feed_sources AS source ON source.source_key = feed.source_key
                LEFT JOIN property_feed_field_checks AS check_record ON feed.listing_id IS NOT NULL
                  AND check_record.review_id = (
                    SELECT id FROM property_reviews
                    WHERE listing_id = p.id AND action = 'verify' ORDER BY id DESC LIMIT 1
                  )
                WHERE p.status = 'verified' AND p.availability = 'available'
                  AND p.reviewed_at >= ?
                  AND p.latitude BETWEEN ? AND ? AND p.longitude BETWEEN ? AND ?
                  AND (feed.listing_id IS NULL OR (source.enabled = 1 AND check_record.checked_on >= ?))
                ORDER BY p.reviewed_at DESC, p.id
                """,
                (cutoff, south, north, west, east, checked_cutoff),
            )
            for row in rows:
                if in_listing_scope((row["longitude"], row["latitude"]), analysis):
                    result.append(VerifiedProperty.model_validate(dict(row)))
                    if len(result) == PUBLIC_LIMIT:
                        break
        return result

    def queue(self, status: ReviewStatus) -> list[dict]:
        with closing(self._connect()) as connection:
            return [
                dict(row)
                for row in connection.execute(
                    """
                    SELECT id, address, postal_code, availability, submitted_at, reviewed_at
                    FROM property_listings WHERE status = ?
                    ORDER BY submitted_at, id LIMIT 100
                    """,
                    (status,),
                )
            ]

    def show(self, id_: str) -> dict:
        with closing(self._connect()) as connection:
            return {
                "listing": dict(self._get(connection, id_)),
                "feed": self._feed(connection, id_),
                "reviews": [
                    dict(row)
                    for row in connection.execute(
                        """
                        SELECT r.action, r.note, r.reviewed_at, staff.username AS reviewer,
                               check_record.checked_on, check_record.method,
                               check_record.asking_rent_inr AS checked_rent_inr,
                               check_record.availability AS checked_availability
                        FROM property_reviews AS r
                        LEFT JOIN property_review_staff AS staff ON staff.review_id = r.id
                        LEFT JOIN property_feed_field_checks AS check_record ON check_record.review_id = r.id
                        WHERE r.listing_id = ? ORDER BY r.id
                        """,
                        (id_,),
                    )
                ],
            }

    @staticmethod
    def _get(connection: sqlite3.Connection, id_: str) -> sqlite3.Row:
        row = connection.execute("SELECT * FROM property_listings WHERE id = ?", (id_,)).fetchone()
        if row is None:
            raise ValueError("Unknown property submission ID.")
        return row

    @staticmethod
    def _feed(connection: sqlite3.Connection, id_: str) -> dict | None:
        row = connection.execute(
            """
            SELECT feed.source_key, source.source_name, source.attribution_url, source.enabled,
                   feed.external_id, feed.source_updated_at, feed.imported_at, feed.imported_by
            FROM property_feed_records AS feed
            JOIN property_feed_sources AS source ON source.source_key = feed.source_key
            WHERE feed.listing_id = ?
            """,
            (id_,),
        ).fetchone()
        return dict(row) if row else None

    def review(
        self,
        id_: str,
        action: Action,
        note: str,
        availability: Availability | None = None,
        *,
        reviewer: str | None = None,
        expected: tuple[ReviewStatus, str | None] | None = None,
        field_check: FieldCheck | None = None,
    ) -> None:
        required, next_status = {
            "verify": (("pending", "verified"), "verified"),
            "reject": (("pending",), "rejected"),
            "withdraw": (("verified",), "withdrawn"),
        }[action]
        note = note.strip()
        if not 5 <= len(note) <= 500:
            raise ValueError("Record a review note of 5–500 characters.")
        if availability is not None and action != "verify":
            raise ValueError("Set availability only when verifying a listing.")
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            listing = self._get(connection, id_)
            if expected is not None and expected != (listing["status"], listing["reviewed_at"]):
                raise ReviewConflict("This submission changed. Reload it before reviewing again.")
            if listing["status"] not in required:
                raise ValueError(f"Cannot {action} a {listing['status']} submission.")
            now = datetime.now(UTC)
            feed = self._feed(connection, id_) if action == "verify" else None
            if feed:
                if not feed["enabled"]:
                    raise ValueError("This partner source is disabled.")
                if field_check is None or availability is None:
                    raise ValueError(
                        "Record the check date, method, confirmed asking rent and availability."
                    )
                today = now.astimezone(INDIA_TIME).date()
                reported = (
                    datetime.fromisoformat(feed["source_updated_at"]).astimezone(INDIA_TIME).date()
                )
                if not max(reported, today - REVIEW_MAX_AGE) <= field_check.checked_on <= today:
                    raise ValueError(
                        "Use a check date on or after the partner report and within the past 30 days."
                    )
                if field_check.asking_rent_inr != listing["monthly_rent_inr"]:
                    raise ValueError(
                        "The checked asking rent differs from the listing. Request an updated partner record."
                    )
            elif field_check is not None:
                raise ValueError("Field-check data applies to partner verification only.")
            updated = now.isoformat()
            connection.execute(
                """
                UPDATE property_listings SET status = ?, availability = ?, reviewed_at = ?
                WHERE id = ?
                """,
                (next_status, availability or listing["availability"], updated, id_),
            )
            review_id = record_review(connection, id_, action, note, updated, reviewer)
            if field_check is not None:
                connection.execute(
                    """
                    INSERT INTO property_feed_field_checks
                        (review_id, checked_on, method, asking_rent_inr, availability)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        review_id,
                        field_check.checked_on.isoformat(),
                        field_check.method,
                        field_check.asking_rent_inr,
                        availability,
                    ),
                )


@lru_cache(maxsize=4)
def property_store(path: Path) -> PropertyStore:
    return PropertyStore(path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=property_database_path())
    commands = parser.add_subparsers(dest="command", required=True)
    queue = commands.add_parser("queue", help="List submissions for review")
    queue.add_argument(
        "--status", choices=("pending", "verified", "rejected", "withdrawn"), default="pending"
    )
    commands.add_parser("show", help="Inspect evidence and review history").add_argument("id")
    for action in ("verify", "reject", "withdraw"):
        command = commands.add_parser(action)
        command.add_argument("id")
        command.add_argument("--note", required=True)
        if action == "verify":
            command.add_argument("--availability", choices=AVAILABILITY)
            command.add_argument("--checked-on")
            command.add_argument("--check-method", choices=FIELD_METHODS)
            command.add_argument("--checked-rent", type=int)
    args = parser.parse_args()
    try:
        store = PropertyStore(args.database)
        if args.command == "queue":
            output = store.queue(args.status)
        elif args.command == "show":
            output = store.show(args.id)
        else:
            check_values = {
                "checked_on": getattr(args, "checked_on", None),
                "method": getattr(args, "check_method", None),
                "asking_rent_inr": getattr(args, "checked_rent", None),
            }
            field_check = (
                FieldCheck.model_validate(check_values)
                if any(value is not None for value in check_values.values())
                else None
            )
            store.review(
                args.id,
                args.command,
                args.note,
                getattr(args, "availability", None),
                field_check=field_check,
            )
            output = {"id": args.id, "status": store.show(args.id)["listing"]["status"]}
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.error(str(error))
    print(json.dumps(output, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
