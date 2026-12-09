"""Fixed-window limits for property submissions and staff sign-in."""

import hashlib
import json
import logging
import sqlite3
from collections.abc import Sequence
from contextlib import closing
from datetime import UTC, datetime
from time import time
from typing import Literal

WINDOW = 900
LOG = logging.getLogger(__name__)
RateLimitScope = Literal[
    "submission-client",
    "submission-analysis",
    "submission-global",
    "staff-client",
    "staff-client-account",
    "staff-global",
    "staff-password-capacity",
]


class RateLimited(Exception):
    def __init__(self, retry_after: int, scope: RateLimitScope) -> None:
        self.retry_after = retry_after
        self.scope = scope


def log_denial(
    error: RateLimited, operation: Literal["staff_sign_in", "property_submission"]
) -> None:
    LOG.warning(
        "%s",
        json.dumps(
            {
                "event": "bizspot_rate_limit",
                "operation": operation,
                "scope": error.scope,
                "retry_after_s": error.retry_after,
                "timestamp": datetime.now(UTC).isoformat(timespec="seconds"),
            },
            separators=(",", ":"),
        ),
    )


SCHEMA = """
CREATE TABLE IF NOT EXISTS property_rate_limits (
    bucket INTEGER NOT NULL,
    scope TEXT NOT NULL,
    digest TEXT NOT NULL,
    hits INTEGER NOT NULL,
    PRIMARY KEY (bucket, scope, digest)
);
"""


def charge(
    connection: sqlite3.Connection,
    limits: Sequence[tuple[RateLimitScope, str, int]],
    *,
    now: int | None = None,
) -> None:
    instant = int(time()) if now is None else now
    bucket = instant - instant % WINDOW
    with closing(connection), connection:
        connection.execute("BEGIN IMMEDIATE")
        connection.execute("DELETE FROM property_rate_limits WHERE bucket < ?", (bucket,))
        for scope, value, cap in limits:
            digest = hashlib.sha256(f"{bucket}:{value}".encode()).hexdigest()
            changed = connection.execute(
                """
                INSERT INTO property_rate_limits (bucket, scope, digest, hits)
                VALUES (?, ?, ?, 1)
                ON CONFLICT(bucket, scope, digest) DO UPDATE SET hits = hits + 1
                WHERE hits < ?
                """,
                (bucket, scope, digest, cap),
            ).rowcount
            if changed != 1:
                raise RateLimited(bucket + WINDOW - instant, scope)
