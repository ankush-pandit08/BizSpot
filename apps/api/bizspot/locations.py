import json
import math
import re
import sqlite3
import unicodedata
from contextlib import closing
from functools import cache
from heapq import nsmallest
from itertools import chain
from pathlib import Path

from .models import Location

KALYAN_ID = 1268295
PILOT_BOUNDS = (19.208, 73.108, 19.266, 73.174)
DATA_BOUNDS = (19.201, 73.101, 19.273, 73.181)
CATALOG_PATH = Path(__file__).with_name("data") / "india-places.sqlite3"
OSM_LOCALITIES_PATH = Path(__file__).with_name("data") / "osm-localities.json"
OSM_LOCALITY_ID_OFFSET = 100_000_000_000
Bounds = tuple[float, float, float, float]

_PLACE_COLUMNS = "p.id, p.name, a.region, a.district, p.lon, p.lat, p.population"
_MATCHES = f"""
    SELECT {_PLACE_COLUMNS}, n.key, n.canonical, a.search_key
    FROM names AS n
    JOIN places AS p ON p.id = n.place_id
    JOIN areas AS a ON a.id = p.area_id
"""


def normalize_name(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def _open_catalog(path: Path | None = None) -> sqlite3.Connection:
    connection = sqlite3.connect((path or CATALOG_PATH).as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    return connection


def _location(row: sqlite3.Row | dict) -> Location:
    return Location(
        id=row["id"],
        name=row["name"],
        region=row["region"],
        district=row["district"],
        center=(row["lon"], row["lat"]),
        population=row["population"],
    )


@cache
def _read_locality_rows(catalog_path: Path, locality_path: Path) -> tuple[dict, ...]:
    """Index supplementary OSM places and known municipal search aliases."""
    data = json.loads(locality_path.read_bytes())
    rows = []
    for item in data["places"]:
        lon, lat = item["center"]
        place = {
            "id": OSM_LOCALITY_ID_OFFSET + item["osm_node_id"],
            "name": item["name"],
            "lon": lon,
            "lat": lat,
            "region": item["region"],
            "district": item["district"],
            "population": 0,
            "search_key": normalize_name(
                " ".join((item["region"], item["district"], "district", item["search_context"]))
            ),
        }
        canonical = normalize_name(place["name"])
        for key in {canonical, *(normalize_name(alias) for alias in item["aliases"])}:
            rows.append({**place, "key": key, "canonical": key == canonical})

    with closing(_open_catalog(catalog_path)) as catalog:
        for item in data["existing_place_aliases"]:
            row = catalog.execute(
                f"SELECT {_PLACE_COLUMNS}, a.search_key FROM places AS p "
                "JOIN areas AS a ON a.id = p.area_id WHERE p.id = ?",
                (item["id"],),
            ).fetchone()
            if row is None:
                continue
            base = dict(row)
            base["search_key"] += " " + normalize_name(item["search_context"])
            canonical = normalize_name(row["name"])
            for key in {canonical, *(normalize_name(alias) for alias in item["aliases"])}:
                rows.append({**base, "key": key, "canonical": key == canonical})
    return tuple(rows)


def _locality_rows() -> tuple[dict, ...]:
    return _read_locality_rows(CATALOG_PATH, OSM_LOCALITIES_PATH)


def get_location(id_: int) -> Location | None:
    if id_ >= OSM_LOCALITY_ID_OFFSET:
        return next((_location(row) for row in _locality_rows() if row["id"] == id_), None)
    with closing(_open_catalog()) as catalog:
        row = catalog.execute(
            f"SELECT {_PLACE_COLUMNS} FROM places AS p JOIN areas AS a ON a.id = p.area_id WHERE p.id = ?",
            (id_,),
        ).fetchone()
    return _location(row) if row else None


def catalog_areas() -> list[dict]:
    with closing(_open_catalog()) as catalog:
        catalog_rows = catalog.execute("""
            WITH area_places AS (
                SELECT id, name, population, area_id,
                    count(*) OVER (PARTITION BY area_id) AS searchable_places,
                    row_number() OVER (PARTITION BY area_id ORDER BY population DESC, id) AS priority
                FROM places
            )
            SELECT a.region, a.district, p.searchable_places, p.id, p.name, p.population
            FROM area_places AS p JOIN areas AS a ON a.id = p.area_id
            WHERE p.priority = 1
            ORDER BY a.region, a.district
        """).fetchall()

    areas = {(row["region"], row["district"]): dict(row) for row in catalog_rows}
    for row in _locality_rows():
        if row["id"] < OSM_LOCALITY_ID_OFFSET or not row["canonical"]:
            continue
        key = (row["region"], row["district"])
        if key in areas:
            areas[key]["searchable_places"] += 1
        else:
            areas[key] = {
                "region": row["region"],
                "district": row["district"],
                "searchable_places": 1,
                "id": row["id"],
                "name": row["name"],
                "population": 0,
            }
    return list(areas.values())


def alternative_sample_places(sampled: dict[tuple[str, str], list[Location]]) -> dict:
    """Choose the highest-population catalog place outside previous sample windows."""
    candidates = {}
    bounds = {key: [evidence_bounds(place) for place in places] for key, places in sampled.items()}
    if not bounds:
        return candidates
    with closing(_open_catalog()) as catalog:
        rows = catalog.execute(
            f"SELECT {_PLACE_COLUMNS} FROM places AS p JOIN areas AS a ON a.id = p.area_id "
            "WHERE a.district IS NOT NULL ORDER BY p.population DESC, p.id"
        )
        for row in rows:
            key = (row["region"], row["district"])
            if key not in bounds or key in candidates:
                continue
            place = _location(row)
            south, west, north, east = evidence_bounds(place)
            if any(
                south <= old_north and north >= old_south and west <= old_east and east >= old_west
                for old_south, old_west, old_north, old_east in bounds[key]
            ):
                continue
            candidates[key] = place
            if len(candidates) == len(bounds):
                break
    return candidates


def kalyan() -> Location:
    place = get_location(KALYAN_ID)
    if place is None:
        raise RuntimeError("The bundled place catalog is missing Kalyan")
    return place


def _matches_admin(terms: list[str], area: str) -> bool:
    words = area.split()
    return all(any(word.startswith(term) for word in words) for term in terms)


def _exact_matches(value: str) -> list[sqlite3.Row | dict]:
    name, _, qualifier = normalize_name(value).partition(",")
    qualifier_terms = qualifier.replace(",", " ").split()
    with closing(_open_catalog()) as catalog:
        rows = catalog.execute(_MATCHES + " WHERE n.key = ?", (name.strip(),)).fetchall()
    supplemental = (row for row in _locality_rows() if row["key"] == name.strip())
    candidates = {}
    for row in chain(rows, supplemental):
        if not _matches_admin(qualifier_terms, row["search_key"]):
            continue
        existing = candidates.get(row["id"])
        if existing is None or row["canonical"]:
            candidates[row["id"]] = row
    primary = [row for row in candidates.values() if row["canonical"]]
    # A supplemental alias may be a different locality from an exact GeoNames name.
    if any(
        row["id"] >= OSM_LOCALITY_ID_OFFSET and not row["canonical"] for row in candidates.values()
    ):
        return list(candidates.values())
    return primary or list(candidates.values())


def exact_location(value: str) -> Location | None:
    matches = _exact_matches(value)
    return _location(matches[0]) if len(matches) == 1 else None


def search_locations(text: str) -> list[Location]:
    name, separator, qualifier = normalize_name(text).partition(",")
    terms = name.split()
    if not terms:
        return []
    prefix = terms[0]
    qualifier_terms = qualifier.replace(",", " ").split()
    candidates = {}
    with closing(_open_catalog()) as catalog:
        rows = catalog.execute(
            _MATCHES + " WHERE n.key >= ? AND n.key < ?", (prefix, prefix + "\U0010ffff")
        )
        supplemental = (row for row in _locality_rows() if row["key"].startswith(prefix))
        for row in chain(rows, supplemental):
            words = row["key"].split()
            matched = 0
            for word, term in zip(words, terms):
                if not word.startswith(term):
                    break
                matched += 1
            if separator and matched != len(terms):
                continue
            if not _matches_admin(terms[matched:] + qualifier_terms, row["search_key"]):
                continue
            exact = matched == len(words) and row["key"] == " ".join(terms[:matched])
            relevance = 0 if exact and row["canonical"] else 1 if exact else 2
            key = (relevance, -matched, -row["population"], row["name"], row["id"])
            current = candidates.get(row["id"])
            if current is None or key < current[0]:
                candidates[row["id"]] = (key, row)
    return [_location(row) for _, row in nsmallest(12, candidates.values())]


def prompt_location_match(text: str) -> tuple[Location | None, bool]:
    for match in re.finditer(r"\b(?:in|near|around|at)\s+([^.,!?;\n]+)", text, re.IGNORECASE):
        if re.match(
            r"(?:me|here|my (?:current )?(?:location|area))\b", match.group(1), re.IGNORECASE
        ):
            continue
        words = match.group(1).split()[:6]
        for length in range(len(words), 0, -1):
            phrase = " ".join(words[:length])
            matches = _exact_matches(phrase)
            if matches:
                context = re.match(r",\s*([^.,!?;\n]+)", text[match.end() :])
                if context:
                    qualifiers = normalize_name(context[1]).split()[:8]
                    for size in range(len(qualifiers), 0, -1):
                        qualified = [
                            row
                            for row in matches
                            if _matches_admin(qualifiers[:size], row["search_key"])
                        ]
                        if qualified:
                            matches = qualified
                            break
                return (_location(matches[0]) if len(matches) == 1 else None), True
    return None, False


def location_from_prompt(text: str) -> Location | None:
    return prompt_location_match(text)[0]


def scoring_bounds(location: Location) -> Bounds:
    if location.id == KALYAN_ID:
        return PILOT_BOUNDS
    return _window(location, latitude_radius=0.029, longitude_radius=0.031)


def evidence_bounds(location: Location) -> Bounds:
    if location.id == KALYAN_ID:
        return DATA_BOUNDS
    return _window(location, latitude_radius=0.036, longitude_radius=0.038)


def _window(location: Location, latitude_radius: float, longitude_radius: float) -> Bounds:
    lon, lat = location.center
    lon_radius = longitude_radius / math.cos(math.radians(lat))
    return (
        round(lat - latitude_radius, 5),
        round(lon - lon_radius, 5),
        round(lat + latitude_radius, 5),
        round(lon + lon_radius, 5),
    )
