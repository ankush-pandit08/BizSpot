"""Build the offline India place index from GeoNames exports."""

import argparse
import json
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from .locations import KALYAN_ID, normalize_name


def build(cities_file: Path, admin_file: Path, destination: Path) -> None:
    states = {
        fields[0]: fields[2]
        for line in admin_file.read_text(encoding="utf-8").splitlines()
        if (fields := line.split("\t"))[0].startswith("IN.")
    }
    places = []
    with ZipFile(cities_file) as archive, archive.open("cities500.txt") as rows:
        for raw in rows:
            row = raw.decode("utf-8").rstrip("\r\n").split("\t")
            if row[8] != "IN" or row[6] != "P" or row[7] in {"PPLH", "PPLQ", "PPLW"}:
                continue
            name = row[2] or row[1]
            aliases = sorted(
                {
                    alias
                    for alias in [row[1], *row[3].split(",")]
                    if 3 <= len(alias) <= 80
                    and any(char.isalpha() for char in alias)
                    and alias != name
                }
            )
            places.append(
                [
                    int(row[0]),
                    name,
                    states.get("IN." + row[10], "India"),
                    float(row[5]),
                    float(row[4]),
                    int(row[14]),
                    aliases,
                ]
            )
    places.sort(key=lambda place: place[0])
    if len(places) < 5000 or not any(place[0] == 1268295 for place in places):
        raise ValueError("India place catalog is incomplete")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(
        "[\n" + ",\n".join(json.dumps(place, ensure_ascii=False) for place in places) + "\n]\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(places)} places")


def _admin_names(path: Path) -> dict[str, tuple[str, str]]:
    with path.open(encoding="utf-8") as lines:
        return {
            row[0]: (row[1], row[2])
            for line in lines
            if (row := line.split("\t"))[0].startswith("IN.")
        }


def _store_places(database: sqlite3.Connection, places: list, names: list) -> None:
    database.executemany("INSERT INTO places VALUES (?, ?, ?, ?, ?, ?)", places)
    database.executemany("INSERT INTO names VALUES (?, ?, ?)", sorted(names))
    places.clear()
    names.clear()


def build_india_catalog(source: Path, admin1: Path, admin2: Path, destination: Path) -> int:
    states = _admin_names(admin1)
    districts = _admin_names(admin2)
    destination.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=destination.parent) as temp:
        staging = Path(temp) / destination.name
        with closing(sqlite3.connect(staging)) as database, ZipFile(source) as archive:
            database.executescript("""
                CREATE TABLE areas (id INTEGER PRIMARY KEY, region TEXT NOT NULL,
                    district TEXT, search_key TEXT NOT NULL);
                CREATE TABLE places (id INTEGER PRIMARY KEY, name TEXT NOT NULL,
                    lon REAL NOT NULL, lat REAL NOT NULL, population INTEGER NOT NULL,
                    area_id INTEGER NOT NULL REFERENCES areas(id));
                CREATE TABLE names (key TEXT NOT NULL, place_id INTEGER NOT NULL REFERENCES places(id),
                    canonical INTEGER NOT NULL, PRIMARY KEY (key, place_id)) WITHOUT ROWID;
            """)
            area_ids: dict[tuple[str, str | None], int] = {}
            places = []
            names = []
            with archive.open("IN.txt") as lines:
                for line in lines:
                    row = line.decode("utf-8").rstrip("\r\n").split("\t")
                    if row[8] != "IN" or row[6] != "P" or row[7] in {"PPLH", "PPLQ", "PPLW"}:
                        continue
                    place_id = int(row[0])
                    name = row[2] or row[1]
                    state_code = "IN." + row[10]
                    region, region_alias = states.get(state_code, ("India", ""))
                    district, district_alias = districts.get(state_code + "." + row[11], (None, ""))
                    area = (region, district)
                    if area not in area_ids:
                        area_ids[area] = len(area_ids) + 1
                        admin_names = [region, region_alias, district or "", district_alias]
                        if district and not district.casefold().endswith("division"):
                            admin_names.append("district")
                        words = normalize_name(" ".join(admin_names).replace(",", " ")).split()
                        search_key = " ".join(dict.fromkeys(words))
                        database.execute(
                            "INSERT INTO areas VALUES (?, ?, ?, ?)",
                            (area_ids[area], region, district, search_key),
                        )
                    places.append(
                        (
                            place_id,
                            name,
                            float(row[5]),
                            float(row[4]),
                            int(row[14] or "0"),
                            area_ids[area],
                        )
                    )
                    canonical = normalize_name(name)
                    aliases = {
                        normalize_name(alias)
                        for alias in [row[1], *row[3].split(",")]
                        if 3 <= len(alias) <= 80 and any(char.isalpha() for char in alias)
                    }
                    names.extend((key, place_id, key == canonical) for key in aliases | {canonical})
                    if len(places) >= 10_000:
                        _store_places(database, places, names)
            _store_places(database, places, names)
            count = database.execute("SELECT count(*) FROM places").fetchone()[0]
            kalyan_exists = database.execute(
                "SELECT 1 FROM places WHERE id = ?", (KALYAN_ID,)
            ).fetchone()
            if count < 5_000 or not kalyan_exists:
                raise ValueError("India place catalog is incomplete")
            database.commit()
            database.execute("VACUUM")
        staging.replace(destination)
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cities", type=Path, help="IN.zip or the legacy cities500.zip")
    parser.add_argument("admin", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument(
        "--districts", type=Path, help="GeoNames admin2Codes.txt for the India catalog"
    )
    args = parser.parse_args()
    if args.districts:
        count = build_india_catalog(args.cities, args.admin, args.districts, args.destination)
        print(f"Wrote {count:,} Indian places")
    else:
        build(args.cities, args.admin, args.destination)
