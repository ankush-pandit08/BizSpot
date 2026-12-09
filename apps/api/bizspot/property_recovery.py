"""Back up the pilot SQLite store and restore a verified copy to a new path."""

import argparse
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import NamedTemporaryFile
from time import monotonic

from .property_listings import property_database_path

PROPERTY_TABLES = {"property_listings", "property_reviews"}
STAFF_TABLES = {"staff_accounts", "staff_sessions"}
PARTNER_TABLES = {"property_feed_sources", "property_feed_records", "property_feed_field_checks"}
SIDECARS = ("", "-wal", "-shm", "-journal")


def check_destination(path: Path) -> None:
    if any(os.path.lexists(str(path) + suffix) for suffix in SIDECARS):
        raise ValueError("Choose a new destination without an existing database or SQLite sidecar.")


def verify_store(connection: sqlite3.Connection) -> set[str]:
    if connection.execute("PRAGMA integrity_check").fetchone() != ("ok",):
        raise ValueError("The copy did not pass SQLite integrity checks.")
    if connection.execute("PRAGMA foreign_key_check").fetchone() is not None:
        raise ValueError("The copy has broken database references.")
    tables = {
        name
        for (name,) in connection.execute("SELECT name FROM sqlite_schema WHERE type = 'table'")
    }
    if not (PROPERTY_TABLES <= tables or STAFF_TABLES <= tables):
        raise ValueError("The input is not an initialized BizSpot property or staff store.")
    for expected in (PROPERTY_TABLES, STAFF_TABLES, PARTNER_TABLES):
        if expected & tables and not expected <= tables:
            raise ValueError("The store is missing part of the BizSpot schema.")
    return tables


def copy_store(source: Path, destination: Path) -> None:
    """Create a standalone copy without exporting or restoring active browser sessions."""
    source = source.resolve(strict=True)
    if not source.is_file():
        raise ValueError("Choose a BizSpot SQLite database file.")
    # Preserve the destination filename so an existing symlink is detected.
    destination = destination.parent.resolve(strict=True) / destination.name
    check_destination(destination)
    deadline = monotonic() + 30

    def check_time(_status: int, _remaining: int, _total: int) -> None:
        if monotonic() > deadline:
            raise ValueError(
                "SQLite did not finish copying in time. Retry during a quieter period."
            )

    with NamedTemporaryFile(
        dir=destination.parent, prefix=".bizspot-copy-", delete=False
    ) as staging:
        temporary = Path(staging.name)
    try:
        with (
            closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True, timeout=5)) as original,
            closing(sqlite3.connect(temporary)) as copied,
        ):
            copied.execute("PRAGMA trusted_schema = OFF")
            original.backup(copied, pages=128, progress=check_time)
            if copied.execute("PRAGMA journal_mode = DELETE").fetchone() != ("delete",):
                raise ValueError("SQLite did not create a standalone database.")
            tables = verify_store(copied)
            if "staff_sessions" in tables:
                copied.execute("PRAGMA secure_delete = ON")
                with copied:
                    copied.execute("DELETE FROM staff_sessions")
        with temporary.open("r+b") as contents:
            os.fsync(contents.fileno())
        check_destination(destination)
        # Publish the verified file without overwriting a concurrent copy.
        os.link(temporary, destination)
    finally:
        temporary.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    backup = commands.add_parser("backup", help="Copy the live store to a new private file")
    backup.add_argument("destination", type=Path)
    backup.add_argument("--database", type=Path, default=property_database_path())
    restore = commands.add_parser("restore", help="Prepare or rehearse a restore at a new file")
    restore.add_argument("backup", type=Path)
    restore.add_argument("destination", type=Path)
    args = parser.parse_args()
    source = args.database if args.action == "backup" else args.backup
    try:
        copy_store(source, args.destination)
    except FileExistsError:
        parser.exit(1, "Property recovery failed. Choose a new destination.\n")
    except (OSError, sqlite3.Error, ValueError) as error:
        parser.exit(1, f"Property recovery failed. {error}\n")
    print(f"Verified {args.action} created. Staff must sign in again when using this copy.")


if __name__ == "__main__":
    main()
