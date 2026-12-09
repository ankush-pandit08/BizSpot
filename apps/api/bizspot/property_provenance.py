"""Provenance and field-check records shared by import, review, and discovery."""

from datetime import date, datetime, timedelta, timezone
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl

from .models import RequestModel

INDIA_TIME = timezone(timedelta(hours=5, minutes=30))
FieldMethod = Literal["site_visit", "owner_confirmation", "broker_confirmation"]
FIELD_METHODS = ("site_visit", "owner_confirmation", "broker_confirmation")

SCHEMA = """
CREATE TABLE IF NOT EXISTS property_feed_sources (
    source_key TEXT PRIMARY KEY,
    source_name TEXT NOT NULL,
    attribution_url TEXT NOT NULL,
    authorization_reference TEXT NOT NULL,
    registered_at TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
);
CREATE TABLE IF NOT EXISTS property_feed_records (
    listing_id TEXT PRIMARY KEY REFERENCES property_listings(id),
    source_key TEXT NOT NULL REFERENCES property_feed_sources(source_key),
    external_id TEXT NOT NULL,
    source_updated_at TEXT NOT NULL,
    payload_hash TEXT NOT NULL,
    imported_at TEXT NOT NULL,
    imported_by TEXT NOT NULL,
    UNIQUE (source_key, external_id, source_updated_at)
);
CREATE INDEX IF NOT EXISTS property_reviews_listing ON property_reviews(listing_id, id);
CREATE TABLE IF NOT EXISTS property_feed_field_checks (
    review_id INTEGER PRIMARY KEY REFERENCES property_reviews(id),
    checked_on TEXT NOT NULL,
    method TEXT NOT NULL,
    asking_rent_inr INTEGER NOT NULL,
    availability TEXT NOT NULL
);
"""


class FieldCheck(RequestModel):
    checked_on: date
    method: FieldMethod
    asking_rent_inr: int = Field(ge=1, le=10_000_000, strict=True)


class FeedProvenance(BaseModel):
    source_key: str
    source_name: str
    attribution_url: HttpUrl
    external_id: str
    source_updated_at: datetime
    imported_at: datetime
    imported_by: str
    enabled: bool
