"""Import bounded batches from an operator-authorized partner into the review queue."""

import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
from datetime import UTC, datetime
from pathlib import Path
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, HttpUrl, field_validator, model_validator
from pydantic_core import PydanticCustomError

from .models import RequestModel
from .nearby import in_india
from .property_listings import (
    DuplicateProperty,
    PropertyFields,
    connect_property_database,
    insert_pending_property,
    property_database_path,
    property_store,
    record_review,
)

SOURCE_KEY = r"^[a-z][a-z0-9_-]{2,39}$"
BATCH_LIMIT = 10
ImportOutcome = Literal["created", "revised", "unchanged", "older", "conflict"]


class PartnerSource(RequestModel):
    source_key: str = Field(pattern=SOURCE_KEY)
    source_name: str = Field(min_length=2, max_length=100)
    attribution_url: HttpUrl

    @field_validator("attribution_url")
    @classmethod
    def https_attribution(cls, url: HttpUrl) -> HttpUrl:
        PropertyFields.validate_public_link(url)
        return url


class PartnerRegistration(PartnerSource):
    authorization_reference: str = Field(min_length=10, max_length=2000)


class FeedListing(PropertyFields):
    external_id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9._:/-]{0,79}$")
    source_updated_at: AwareDatetime

    @field_validator("source_updated_at", mode="before")
    @classmethod
    def require_dated_source(cls, value: object) -> object:
        if not isinstance(value, (str, datetime)):
            raise PydanticCustomError(
                "partner_timestamp", "Provide a source update date with an explicit timezone."
            )
        return value


class FeedBatch(RequestModel):
    source_key: str = Field(pattern=SOURCE_KEY)
    listings: list[FeedListing] = Field(min_length=1, max_length=BATCH_LIMIT)

    @model_validator(mode="after")
    def unique_external_ids(self):
        if len({row.external_id for row in self.listings}) != len(self.listings):
            raise ValueError("Include each partner listing ID only once per batch.")
        return self


class ImportRow(BaseModel):
    external_id: str
    outcome: ImportOutcome
    listing_id: str | None = None
    message: str | None = None


class ImportReport(BaseModel):
    source_key: str
    rows: list[ImportRow]


class SourceUnavailable(ValueError):
    """The operator has not authorized this source for import."""


def _connect(path: Path) -> sqlite3.Connection:
    property_store(path)
    return connect_property_database(path)


def register_source(path: Path, source: PartnerRegistration) -> None:
    with closing(_connect(path)) as connection, connection:
        changed = connection.execute(
            """
            INSERT INTO property_feed_sources
                (source_key, source_name, attribution_url, authorization_reference, registered_at)
            VALUES (?, ?, ?, ?, ?) ON CONFLICT(source_key) DO NOTHING
            """,
            (
                source.source_key,
                source.source_name,
                str(source.attribution_url),
                source.authorization_reference,
                datetime.now(UTC).isoformat(),
            ),
        ).rowcount
        if not changed:
            raise ValueError("This partner source key is already registered.")


def disable_source(path: Path, key: str) -> None:
    with closing(_connect(path)) as connection, connection:
        if not connection.execute(
            "UPDATE property_feed_sources SET enabled = 0 WHERE source_key = ?", (key,)
        ).rowcount:
            raise ValueError("Unknown partner source key.")
        now = datetime.now(UTC).isoformat()
        withdrawn = connection.execute(
            """
            UPDATE property_listings SET status = 'withdrawn', reviewed_at = ?
            WHERE status IN ('pending', 'verified') AND id IN (
                SELECT listing_id FROM property_feed_records WHERE source_key = ?
            )
            RETURNING id
            """,
            (now, key),
        ).fetchall()
        for row in withdrawn:
            record_review(
                connection,
                row["id"],
                "withdraw",
                "The operator disabled the partner source.",
                now,
                None,
            )


def active_sources(path: Path) -> list[PartnerSource]:
    with closing(_connect(path)) as connection:
        return [
            PartnerSource.model_validate(dict(row))
            for row in connection.execute(
                """
                SELECT source_key, source_name, attribution_url
                FROM property_feed_sources WHERE enabled = 1 ORDER BY source_name, source_key
                """
            )
        ]


def _capture_fields(listing: FeedListing) -> PropertyFields:
    return PropertyFields.model_validate(
        listing.model_dump(exclude={"external_id", "source_updated_at"})
    )


def _apply(
    connection: sqlite3.Connection,
    source_key: str,
    row: FeedListing,
    imported_at: str,
    actor: str,
) -> ImportRow:
    timestamp = row.source_updated_at.astimezone(UTC).isoformat(timespec="microseconds")
    public_fields = _capture_fields(row)
    digest = hashlib.sha256(
        json.dumps(
            public_fields.model_dump(mode="json"), sort_keys=True, ensure_ascii=False
        ).encode()
    ).hexdigest()
    latest = connection.execute(
        """
        SELECT feed.listing_id, feed.source_updated_at, feed.payload_hash, listing.status
        FROM property_feed_records AS feed JOIN property_listings AS listing ON listing.id = feed.listing_id
        WHERE feed.source_key = ? AND feed.external_id = ?
        ORDER BY feed.source_updated_at DESC LIMIT 1
        """,
        (source_key, row.external_id),
    ).fetchone()
    if latest and timestamp <= latest["source_updated_at"]:
        response = {"external_id": row.external_id, "listing_id": latest["listing_id"]}
        if timestamp < latest["source_updated_at"]:
            return ImportRow(**response, outcome="older")
        if digest == latest["payload_hash"]:
            return ImportRow(**response, outcome="unchanged")
        return ImportRow(
            **response,
            outcome="conflict",
            message="The existing timestamp describes different details.",
        )

    connection.execute("SAVEPOINT partner_listing")
    try:
        if latest and latest["status"] in {"pending", "verified"}:
            connection.execute(
                "UPDATE property_listings SET status = 'withdrawn', reviewed_at = ? WHERE id = ?",
                (imported_at, latest["listing_id"]),
            )
            record_review(
                connection,
                latest["listing_id"],
                "withdraw",
                "A newer partner record was submitted for review.",
                imported_at,
                actor,
            )
        receipt = insert_pending_property(connection, public_fields)
        connection.execute(
            """
            INSERT INTO property_feed_records (
                listing_id, source_key, external_id, source_updated_at, payload_hash, imported_at, imported_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (receipt.id, source_key, row.external_id, timestamp, digest, imported_at, actor),
        )
    except DuplicateProperty:
        connection.execute("ROLLBACK TO partner_listing")
        return ImportRow(
            external_id=row.external_id,
            outcome="conflict",
            message="An active submission already uses this unit address and PIN code.",
        )
    finally:
        connection.execute("RELEASE partner_listing")
    return ImportRow(
        external_id=row.external_id,
        listing_id=receipt.id,
        outcome="revised" if latest else "created",
    )


def import_batch(path: Path, batch: FeedBatch, actor: str) -> ImportReport:
    now = datetime.now(UTC)
    with closing(_connect(path)) as connection, connection:
        connection.execute("BEGIN IMMEDIATE")
        source = connection.execute(
            "SELECT attribution_url FROM property_feed_sources WHERE source_key = ? AND enabled = 1",
            (batch.source_key,),
        ).fetchone()
        if source is None:
            raise SourceUnavailable("Choose an authorized partner source.")
        host = HttpUrl(source["attribution_url"]).host
        for row in batch.listings:
            if row.source_url.host != host:
                raise ValueError(
                    f"Listing {row.external_id} needs an evidence link on the authorized partner host."
                )
            if row.source_updated_at > now:
                raise ValueError(f"Listing {row.external_id} reports a future source timestamp.")
            if not in_india(row.position):
                raise ValueError(
                    f"Listing {row.external_id} has coordinates outside the India service area."
                )
        return ImportReport(
            source_key=batch.source_key,
            rows=[
                _apply(connection, batch.source_key, row, now.isoformat(), actor)
                for row in batch.listings
            ],
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=property_database_path())
    commands = parser.add_subparsers(dest="command", required=True)
    register = commands.add_parser("register", help="Register a documented partner authorization")
    register.add_argument("source_key")
    register.add_argument("--name", required=True)
    register.add_argument("--url", required=True, help="HTTPS attribution URL and evidence host")
    register.add_argument("--authorization-file", type=Path, required=True)
    commands.add_parser("disable", help="Suspend import and public display").add_argument(
        "source_key"
    )
    commands.add_parser("sources", help="List active sources")
    args = parser.parse_args()
    try:
        if args.command == "sources":
            print(
                json.dumps(
                    [source.model_dump(mode="json") for source in active_sources(args.database)]
                )
            )
        elif args.command == "disable":
            disable_source(args.database, args.source_key)
            print(f"Partner source {args.source_key} disabled.")
        else:
            with args.authorization_file.open(encoding="utf-8-sig") as stream:
                note = stream.read(2001)
            if not 10 <= len(note.strip()) <= 2000:
                raise ValueError(
                    "The authorization file must contain a private reference of 10–2000 characters."
                )
            source = PartnerRegistration(
                source_key=args.source_key,
                source_name=args.name,
                attribution_url=args.url,
                authorization_reference=note,
            )
            register_source(args.database, source)
            print(f"Partner source {args.source_key} registered.")
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
