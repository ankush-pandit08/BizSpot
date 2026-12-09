"""Provision local staff accounts and store revocable moderation sessions."""

import argparse
import hashlib
import hmac
import re
import secrets
import sqlite3
from contextlib import closing
from functools import lru_cache
from getpass import getpass
from pathlib import Path
from threading import BoundedSemaphore
from time import time

from .property_limits import SCHEMA as RATE_LIMIT_SCHEMA
from .property_limits import RateLimited
from .property_listings import connect_property_database, property_database_path

SESSION_AGE = 8 * 60 * 60
USERNAME = r"[a-z][a-z0-9_.-]{2,47}"
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}")
password_slots = BoundedSemaphore(value=4)
SCHEMA = """
CREATE TABLE IF NOT EXISTS staff_accounts (
    username TEXT PRIMARY KEY,
    salt BLOB NOT NULL,
    password_hash BLOB NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1))
);
CREATE TABLE IF NOT EXISTS staff_sessions (
    token_hash TEXT PRIMARY KEY,
    username TEXT NOT NULL REFERENCES staff_accounts(username),
    expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_sessions_by_account ON staff_sessions(username);
CREATE INDEX IF NOT EXISTS staff_sessions_by_expiry ON staff_sessions(expires_at);
"""


def _password_hash(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(
        password.encode(), salt=salt, n=2**15, r=8, p=3, maxmem=64 * 1024 * 1024, dklen=32
    )


def _token_hash(token: str | None) -> str | None:
    return hashlib.sha256(token.encode()).hexdigest() if token and TOKEN.fullmatch(token) else None


class StaffStore:
    def __init__(self, path: Path) -> None:
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(connect_property_database(path)) as connection:
            connection.executescript(SCHEMA + RATE_LIMIT_SCHEMA)

    def provision(self, username: str, password: str, *, replace: bool = False) -> None:
        if not re.fullmatch(USERNAME, username):
            raise ValueError("Use a 3–48 character username starting with a lowercase letter.")
        if not 12 <= len(password) <= 128 or not password.strip():
            raise ValueError("Choose a password of 12–128 characters.")
        salt = secrets.token_bytes(16)
        digest = _password_hash(password, salt)
        with closing(connect_property_database(self.path)) as connection, connection:
            if replace:
                if not connection.execute(
                    """
                    UPDATE staff_accounts SET salt = ?, password_hash = ?, enabled = 1
                    WHERE username = ?
                    """,
                    (salt, digest, username),
                ).rowcount:
                    raise ValueError("Staff account was not found.")
                connection.execute("DELETE FROM staff_sessions WHERE username = ?", (username,))
            elif not connection.execute(
                """
                INSERT INTO staff_accounts (username, salt, password_hash)
                VALUES (?, ?, ?) ON CONFLICT(username) DO NOTHING
                """,
                (username, salt, digest),
            ).rowcount:
                raise ValueError("A staff account already uses that username.")

    def disable(self, username: str) -> None:
        with closing(connect_property_database(self.path)) as connection, connection:
            if not connection.execute(
                "UPDATE staff_accounts SET enabled = 0 WHERE username = ?", (username,)
            ).rowcount:
                raise ValueError("Staff account was not found.")
            connection.execute("DELETE FROM staff_sessions WHERE username = ?", (username,))

    def ready(self) -> bool:
        with closing(connect_property_database(self.path)) as connection:
            return (
                connection.execute(
                    "SELECT 1 FROM staff_accounts WHERE enabled = 1 LIMIT 1"
                ).fetchone()
                is not None
            )

    def sign_in(self, username: str, password: str, previous: str | None) -> str | None:
        with closing(connect_property_database(self.path)) as connection:
            account = connection.execute(
                "SELECT salt, password_hash FROM staff_accounts WHERE username = ? AND enabled = 1",
                (username,),
            ).fetchone()
        if not password_slots.acquire(blocking=False):
            raise RateLimited(5, "staff-password-capacity")
        try:
            actual = _password_hash(password, account["salt"] if account else bytes(16))
        finally:
            password_slots.release()
        matches = hmac.compare_digest(actual, account["password_hash"] if account else bytes(32))
        if account is None or not matches:
            return None
        now = int(time())
        token = secrets.token_urlsafe(32)
        with closing(connect_property_database(self.path)) as connection, connection:
            connection.execute("DELETE FROM staff_sessions WHERE expires_at <= ?", (now,))
            if not connection.execute(
                """
                INSERT INTO staff_sessions (token_hash, username, expires_at)
                SELECT ?, username, ? FROM staff_accounts
                WHERE username = ? AND enabled = 1 AND password_hash = ?
                """,
                (_token_hash(token), now + SESSION_AGE, username, account["password_hash"]),
            ).rowcount:
                return None
            if previous_hash := _token_hash(previous):
                connection.execute(
                    "DELETE FROM staff_sessions WHERE token_hash = ?", (previous_hash,)
                )
        return token

    def username(self, token: str | None) -> str | None:
        digest = _token_hash(token)
        if digest is None:
            return None
        with closing(connect_property_database(self.path)) as connection:
            row = connection.execute(
                """
                SELECT s.username FROM staff_sessions AS s
                JOIN staff_accounts AS a ON a.username = s.username
                WHERE s.token_hash = ? AND s.expires_at > ? AND a.enabled = 1
                """,
                (digest, int(time())),
            ).fetchone()
            return row["username"] if row else None

    def sign_out(self, token: str | None) -> None:
        if digest := _token_hash(token):
            with closing(connect_property_database(self.path)) as connection, connection:
                connection.execute("DELETE FROM staff_sessions WHERE token_hash = ?", (digest,))


@lru_cache(maxsize=4)
def staff_store(path: Path) -> StaffStore:
    return StaffStore(path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--database", type=Path, default=property_database_path())
    parser.add_argument("action", choices=("add", "set-password", "disable"))
    parser.add_argument("username")
    args = parser.parse_args()
    username = args.username.strip().lower()
    try:
        store = StaffStore(args.database)
        if args.action == "disable":
            store.disable(username)
        else:
            password = getpass("Staff password: ")
            if password != getpass("Confirm password: "):
                raise ValueError("The passwords differ.")
            store.provision(username, password, replace=args.action == "set-password")
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.error(str(error))
    print(f"Staff account {username} updated.")


if __name__ == "__main__":
    main()
