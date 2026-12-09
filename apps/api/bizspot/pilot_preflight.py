"""Check a BizSpot pilot through the same web origin as the browser."""

import argparse
import re
from dataclasses import dataclass
from datetime import UTC, datetime
from http.cookies import CookieError, SimpleCookie
from time import perf_counter
from urllib.parse import urlsplit

import httpx

from .provider import SOURCE_CLOCK_SKEW
from .scoring import RANKABLE_AGE

API = "/api/v1"
SESSION = API + "/staff/session"
LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


class PreflightError(RuntimeError):
    """A release prerequisite could not be verified."""


def validate_origin(value: str, local: bool) -> str:
    origin = value.rstrip("/")
    try:
        url = urlsplit(origin)
        port = url.port
    except ValueError as error:
        raise PreflightError("Enter a valid web origin.") from error
    if (
        not url.hostname
        or url.username is not None
        or port == 0
        or origin != f"{url.scheme}://{url.netloc}"
        or any(character.isspace() for character in origin)
    ):
        raise PreflightError("Use the web origin without a path, query, or credentials.")
    if local and url.scheme == "http" and url.hostname in LOOPBACK_HOSTS:
        return origin
    if url.scheme != "https":
        raise PreflightError(
            "Use HTTPS for a deployment. Use --local for a loopback HTTP rehearsal."
        )
    if local and url.hostname not in LOOPBACK_HOSTS:
        raise PreflightError("--local only accepts a loopback hostname.")
    return origin


def request(client: httpx.Client, method: str, path: str, status: int = 200, **kwargs):
    try:
        response = client.request(method, path, **kwargs)
    except httpx.RequestError as error:
        raise PreflightError(f"{method} {path} failed ({type(error).__name__}).") from error
    if response.status_code != status:
        hint = ""
        if response.status_code == 404 and path.endswith(("/analysis-questions", "/search")):
            hint = " Check that every API process uses the same BIZSPOT_ANALYSIS_DB, or use one worker."
        raise PreflightError(
            f"{method} {path} expected HTTP {status}, received {response.status_code}.{hint}"
        )
    if path.startswith(API + "/staff/"):
        directives = {
            item.strip().lower() for item in response.headers.get("cache-control", "").split(",")
        }
        if "no-store" not in directives:
            raise PreflightError(f"{method} {path} needs Cache-Control: no-store.")
    return response


def json_body(response: httpx.Response, expected_type: type[dict] | type[list]):
    try:
        body = response.json()
    except ValueError as error:
        raise PreflightError(f"{response.url.path} needs a JSON response.") from error
    if not isinstance(body, expected_type):
        raise PreflightError(f"{response.url.path} returned unexpected JSON.")
    return body


def check_cookie(response: httpx.Response, secure: bool) -> None:
    expected_name = "__Host-bizspot-staff" if secure else "bizspot_staff"
    cookies = SimpleCookie()
    try:
        for header in response.headers.get_list("set-cookie"):
            cookies.load(header)
    except CookieError as error:
        raise PreflightError("The staff session route returned a malformed cookie.") from error
    cookie = cookies.get(expected_name)
    if not (
        cookie is not None
        and bool(cookie["secure"]) == secure
        and cookie["httponly"]
        and cookie["samesite"].lower() == "strict"
        and cookie["path"] == "/"
        and not cookie["domain"]
        and cookie["max-age"] == "0"
    ):
        raise PreflightError(
            "The staff session route did not return the expected cookie attributes."
        )


@dataclass(frozen=True)
class JourneySample:
    timings_ms: dict[str, float]
    analysis_bytes: int
    source_state: str
    dataset_timestamp: str


def check_analysis_journey(
    client: httpx.Client, location_id: int, category: str, expected_status: str = "complete"
) -> JourneySample:
    started = perf_counter()
    response = request(
        client, "POST", API + "/analysis", json={"location_id": location_id, "category": category}
    )
    analysis_ms = (perf_counter() - started) * 1000
    analysis = json_body(response, dict)
    location = analysis.get("location")
    if (
        not isinstance(location, dict)
        or location.get("id") != location_id
        or analysis.get("category") != category
    ):
        raise PreflightError("The benchmark analysis returned a different location or category.")
    source = analysis.get("source")
    if not isinstance(source, dict) or not isinstance(source.get("dataset_timestamp"), str):
        raise PreflightError("The benchmark analysis needs dated evidence.")
    source_state = source.get("state")
    if source_state not in ("live", "cached", "snapshot"):
        raise PreflightError("The benchmark analysis needs a recognized evidence source state.")
    raw_timestamp = source["dataset_timestamp"]
    try:
        timestamp = datetime.fromisoformat(raw_timestamp)
    except ValueError as error:
        raise PreflightError("The map evidence needs a valid timestamp.") from error
    if timestamp.utcoffset() is None:
        raise PreflightError("The map evidence timestamp needs a timezone.")
    age = datetime.now(UTC) - timestamp
    if age < -SOURCE_CLOCK_SKEW:
        raise PreflightError("The map evidence timestamp is too far in the future.")
    areas = analysis.get("areas")
    if (
        not isinstance(areas, list)
        or not areas
        or any(not isinstance(area, dict) for area in areas)
    ):
        raise PreflightError("The benchmark analysis did not return a map grid.")
    if any(
        "suitability" not in area
        or (
            area["suitability"] is not None
            and (type(area["suitability"]) is not int or not 0 <= area["suitability"] <= 100)
        )
        for area in areas
    ):
        raise PreflightError("Map scores must be whole numbers from 0 to 100 or null.")
    ranked = any(area["suitability"] is not None for area in areas)
    if analysis.get("status") != expected_status or ranked != (expected_status == "complete"):
        raise PreflightError(
            f"The benchmark expects {expected_status} analysis and matching grid rankings."
        )
    if ranked and age > RANKABLE_AGE:
        raise PreflightError("Ranked map evidence is stale. Refresh the snapshot and retry.")
    analysis_id = analysis.get("analysis_id")
    if not isinstance(analysis_id, str) or not re.fullmatch(r"[0-9a-f]{32}", analysis_id):
        raise PreflightError(
            "The benchmark did not create an analysis reference. Check the shared cache and API logs."
        )
    scope = {"analysis_id": analysis_id}

    phase = perf_counter()
    answer_response = request(
        client, "POST", API + "/analysis-questions", json={**scope, "topic": "top"}
    )
    question_ms = (perf_counter() - phase) * 1000
    answer = json_body(answer_response, dict)
    cited = answer.get("source")
    correct_status = "answered" if expected_status == "complete" else "insufficient"
    if (
        answer.get("status") != correct_status
        or not isinstance(cited, dict)
        or cited.get("dataset_timestamp") != raw_timestamp
    ):
        raise PreflightError("The benchmark answer must cite the same dated analysis.")

    phase = perf_counter()
    listings = request(client, "POST", API + "/property-listings/search", json=scope)
    listings_ms = (perf_counter() - phase) * 1000
    json_body(listings, list)
    return JourneySample(
        timings_ms={
            "analysis": analysis_ms,
            "question": question_ms,
            "property_search": listings_ms,
            "journey": (perf_counter() - started) * 1000,
        },
        analysis_bytes=len(response.content),
        source_state=source_state,
        dataset_timestamp=raw_timestamp,
    )


def check_deployment(
    client: httpx.Client,
    origin: str,
    location_id: int,
    category: str,
    expected_status: str = "complete",
) -> tuple[str, ...]:
    for path in ("/discover", "/staff"):
        response = request(client, "GET", path)
        if not response.headers.get("content-type", "").startswith("text/html"):
            raise PreflightError(f"{path} needs to serve the web page.")

    session = json_body(request(client, "GET", SESSION), dict)
    if session.get("enabled") is not True or session.get("username") is not None:
        raise PreflightError("Provision a staff account and verify the anonymous session response.")
    for resource in ("properties", "property-sources"):
        request(client, "GET", API + "/staff/" + resource, 401)
    request(client, "DELETE", SESSION, 403, headers={"Origin": "null"})
    sign_out = request(client, "DELETE", SESSION, headers={"Origin": origin})
    check_cookie(sign_out, secure=origin.startswith("https://"))

    check_analysis_journey(client, location_id, category, expected_status)
    return (
        "Discover and staff web pages responded.",
        "Staff account readiness, access, origin, cookie attributes and no-store passed.",
        "Dated benchmark analysis, cited answer and public listing search passed.",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="BizSpot web origin, such as https://bizspot.example")
    parser.add_argument(
        "--location-id", type=int, default=1259229, help="GeoNames ID (default: Pune)"
    )
    parser.add_argument("--category", choices=("cafe", "pharmacy", "grocery"), default="cafe")
    parser.add_argument(
        "--expect",
        choices=("complete", "limited"),
        default="complete",
        help="Expected analysis status (default: complete)",
    )
    parser.add_argument("--local", action="store_true", help="Allow a loopback HTTP rehearsal")
    args = parser.parse_args()
    try:
        origin = validate_origin(args.origin, args.local)
        with httpx.Client(base_url=origin, timeout=30, follow_redirects=False) as client:
            checks = check_deployment(client, origin, args.location_id, args.category, args.expect)
    except PreflightError as error:
        parser.exit(1, f"Pilot preflight failed. {error}\n")
    for check in checks:
        print(check)
    print("Local rehearsal passed." if args.local else "HTTPS pilot preflight passed.")


if __name__ == "__main__":
    main()
