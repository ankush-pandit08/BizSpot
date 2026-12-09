import math
import re
import sqlite3
import unicodedata
from contextlib import closing
from heapq import nsmallest
from pathlib import Path

from .models import Location

KALYAN_ID = 1268295
PILOT_BOUNDS = (19.208, 73.108, 19.266, 73.174)
DATA_BOUNDS = (19.201, 73.101, 19.273, 73.181)
CATALOG_PATH = Path(__file__).with_name("data") / "india-places.sqlite3"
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


def _open_catalog() -> sqlite3.Connection:
    connection = sqlite3.connect(CATALOG_PATH.as_uri() + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    return connection


def _location(row: sqlite3.Row) -> Location:
    return Location(
        id=row["id"],
        name=row["name"],
        region=row["region"],
        district=row["district"],
        center=(row["lon"], row["lat"]),
        population=row["population"],
    )


def get_location(id_: int) -> Location | None:
    with closing(_open_catalog()) as catalog:
        row = catalog.execute(
            f"SELECT {_PLACE_COLUMNS} FROM places AS p JOIN areas AS a ON a.id = p.area_id WHERE p.id = ?",
            (id_,),
        ).fetchone()
    return _location(row) if row else None


def catalog_areas() -> list[sqlite3.Row]:
    with closing(_open_catalog()) as catalog:
        return catalog.execute("""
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


def kalyan() -> Location:
    place = get_location(KALYAN_ID)
    if place is None:
        raise RuntimeError("The bundled place catalog is missing Kalyan")
    return place


def _matches_admin(terms: list[str], area: str) -> bool:
    words = area.split()
    return all(any(word.startswith(term) for word in words) for term in terms)


def _exact_matches(value: str) -> list[sqlite3.Row]:
    name, _, qualifier = normalize_name(value).partition(",")
    qualifier_terms = qualifier.replace(",", " ").split()
    with closing(_open_catalog()) as catalog:
        rows = catalog.execute(_MATCHES + " WHERE n.key = ?", (name.strip(),)).fetchall()
    candidates = [row for row in rows if _matches_admin(qualifier_terms, row["search_key"])]
    primary = [row for row in candidates if row["canonical"]]
    return primary or candidates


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
        for row in catalog.execute(
            _MATCHES + " WHERE n.key >= ? AND n.key < ?", (prefix, prefix + "\U0010ffff")
        ):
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
