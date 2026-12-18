"""Short-lived references to the map result shown in Discover."""

import json
import os
import sqlite3
from collections import OrderedDict
from contextlib import closing
from datetime import UTC, datetime
from functools import cached_property
from pathlib import Path
from threading import Lock
from time import monotonic, time
from uuid import uuid4

from .models import Analysis, Location
from .provider import RANKABLE_AGE

REFERENCE_LIFETIME = 1800
SHARED_CAPACITY = 128
MAX_PAYLOAD_BYTES = 4_000_000
PRUNE_INTERVAL = 60

SCHEMA = """
CREATE TABLE IF NOT EXISTS analysis_references (
    sequence INTEGER PRIMARY KEY,
    analysis_id TEXT NOT NULL UNIQUE,
    expires_at REAL NOT NULL,
    payload BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS analysis_reference_expiry ON analysis_references(expires_at);
"""


class AnalysisPayloadTooLarge(ValueError):
    """The result can be shown on the map but exceeds the shared reference size limit."""


def _rank_expiry(result: Analysis) -> datetime | None:
    if result.status == "complete" and result.source is not None:
        return result.source.dataset_timestamp + RANKABLE_AGE
    return None


def _reference(result: Analysis) -> tuple[str, Analysis]:
    analysis_id = uuid4().hex
    return analysis_id, result.model_copy(update={"analysis_id": analysis_id})


class AnalysisContext:
    """Retain a small analysis history in a single API process."""

    def __init__(self, *, capacity: int = 32, lifetime: int = REFERENCE_LIFETIME) -> None:
        self.capacity = capacity
        self.lifetime = lifetime
        self.entries: OrderedDict[str, tuple[float, Analysis]] = OrderedDict()
        self._lock = Lock()

    def remember(self, result: Analysis) -> Analysis:
        analysis_id, result = _reference(result)
        with self._lock:
            self.entries[analysis_id] = (monotonic() + self.lifetime, result)
            if len(self.entries) > self.capacity:
                self.entries.popitem(last=False)
        return result

    def get(self, analysis_id: str) -> Analysis | None:
        with self._lock:
            entry = self.entries.get(analysis_id)
            if entry is None:
                return None
            expiry, result = entry
            ranked_until = _rank_expiry(result)
            if monotonic() >= expiry or (ranked_until and datetime.now(UTC) >= ranked_until):
                del self.entries[analysis_id]
                return None
            return result


class SharedAnalysisContext:
    """Share short-lived references across API workers on one host."""

    def __init__(
        self, path: Path, *, capacity: int = SHARED_CAPACITY, lifetime: int = REFERENCE_LIFETIME
    ) -> None:
        self.path = path
        self.capacity = capacity
        self.lifetime = lifetime

    @cached_property
    def database(self) -> Path:
        self.path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        try:
            handle = os.open(self.path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(handle)
        with closing(sqlite3.connect(self.path, timeout=2)) as connection:
            connection.executescript(SCHEMA)
        return self.path

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.database, timeout=2)
        try:
            connection.execute("PRAGMA secure_delete = ON")
        except sqlite3.Error:
            connection.close()
            raise
        return connection

    def remember(self, result: Analysis) -> Analysis:
        analysis_id, result = _reference(result)
        record = result.model_dump(mode="json")
        if isinstance(result.location, Location):
            # Population is needed to reconstruct the internal model and is excluded from API JSON.
            record["location"]["population"] = result.location.population
        payload = json.dumps(record, ensure_ascii=False, separators=(",", ":")).encode()
        if len(payload) > MAX_PAYLOAD_BYTES:
            raise AnalysisPayloadTooLarge
        now = time()
        expiry = now + self.lifetime
        if ranked_until := _rank_expiry(result):
            expiry = min(expiry, ranked_until.timestamp())
        with closing(self._connect()) as connection, connection:
            connection.execute("BEGIN IMMEDIATE")
            connection.execute("DELETE FROM analysis_references WHERE expires_at <= ?", (now,))
            connection.execute(
                "INSERT INTO analysis_references (analysis_id, expires_at, payload) VALUES (?, ?, ?)",
                (analysis_id, expiry, payload),
            )
            connection.execute(
                """
                DELETE FROM analysis_references WHERE sequence IN (
                    SELECT sequence FROM analysis_references
                    ORDER BY sequence DESC LIMIT -1 OFFSET ?
                )
                """,
                (self.capacity,),
            )
        return result

    def get(self, analysis_id: str) -> Analysis | None:
        with closing(self._connect()) as connection:
            row = connection.execute(
                "SELECT expires_at, payload FROM analysis_references WHERE analysis_id = ? AND expires_at > ?",
                (analysis_id, time()),
            ).fetchone()
        if row is None or row[0] <= time():
            return None
        return Analysis.model_validate_json(row[1])

    def prune(self) -> None:
        with closing(self._connect()) as connection, connection:
            connection.execute("DELETE FROM analysis_references WHERE expires_at <= ?", (time(),))
