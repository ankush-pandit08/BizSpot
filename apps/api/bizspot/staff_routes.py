"""Staff-only moderation routes and shared property submission limits."""

import ipaddress
import os
import sqlite3
from datetime import date
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, SecretStr, field_validator
from starlette.responses import JSONResponse

from .models import RequestModel
from .property_feeds import (
    FeedBatch,
    ImportReport,
    PartnerSource,
    SourceUnavailable,
    active_sources,
    import_batch,
)
from .property_limits import RateLimited, charge, log_denial
from .property_listings import (
    Action,
    Availability,
    ReviewConflict,
    ReviewStatus,
    connect_property_database,
    property_database_path,
    property_store,
)
from .property_provenance import FeedProvenance, FieldCheck, FieldMethod
from .staff import SESSION_AGE, USERNAME, staff_store

LOCAL_ORIGINS = {"http://localhost:3000", "http://127.0.0.1:3000"}


class StaffLogin(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=rf"^{USERNAME}$")
    password: SecretStr = Field(min_length=1, max_length=128)

    @field_validator("username", mode="before")
    @classmethod
    def normalize(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value


class StaffSession(BaseModel):
    enabled: bool
    username: str | None = None


class QueueEntry(BaseModel):
    id: str
    address: str
    postal_code: str
    availability: Availability
    submitted_at: str
    reviewed_at: str | None


class StaffListing(QueueEntry):
    latitude: float
    longitude: float
    monthly_rent_inr: int
    deposit_inr: int | None
    size_sqft: int
    source_url: HttpUrl
    photo_url: HttpUrl | None
    verification_note: str | None
    contact: str | None
    share_contact: bool
    status: ReviewStatus


class ReviewEntry(BaseModel):
    action: Action
    note: str
    reviewed_at: str
    reviewer: str | None
    checked_on: date | None = None
    method: FieldMethod | None = None
    checked_rent_inr: int | None = None
    checked_availability: Availability | None = None


class ReviewDetails(BaseModel):
    listing: StaffListing
    reviews: list[ReviewEntry]
    feed: FeedProvenance | None = None


class ReviewRequest(RequestModel):
    action: Action
    note: str = Field(min_length=5, max_length=500)
    availability: Availability | None = None
    expected_status: ReviewStatus
    expected_reviewed_at: str | None = Field(max_length=40)
    field_check: FieldCheck | None = None


class PrivateStaffRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def private_response(request: Request) -> Response:
            try:
                response = await handler(request)
            except RequestValidationError:
                response = JSONResponse(
                    {"detail": "Check the requested staff action and try again."}, status_code=422
                )
            except HTTPException as error:
                error.headers = {**(error.headers or {}), "Cache-Control": "no-store"}
                raise
            response.headers["Cache-Control"] = "no-store"
            return response

        return private_response


router = APIRouter(prefix="/v1/staff", route_class=PrivateStaffRoute)
ListingID = Annotated[str, Path(pattern=r"^[0-9a-f]{32}$")]


def _origin() -> str | None:
    configured = os.getenv("BIZSPOT_STAFF_ORIGIN", "").strip()
    if not configured:
        return None
    try:
        parsed = urlsplit(configured)
        if (
            not parsed.hostname
            or parsed.username is not None
            or parsed.password is not None
            or parsed.path
            or parsed.query
            or parsed.fragment
            or configured != f"{parsed.scheme}://{parsed.netloc}"
        ):
            raise ValueError
        if parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1", "::1"}:
            return configured
        if parsed.scheme == "https":
            return configured
    except ValueError:
        pass
    raise HTTPException(503, "Staff access needs a valid web origin.")


def require_staff_origin(request: Request) -> None:
    origin = _origin()
    allowed = {origin} if origin else LOCAL_ORIGINS
    if request.headers.get("origin") not in allowed:
        raise HTTPException(403, "Open the staff page from the configured BizSpot origin.")


def _cookie() -> tuple[str, bool]:
    origin = _origin()
    secure = bool(origin and origin.startswith("https://"))
    return ("__Host-bizspot-staff" if secure else "bizspot_staff"), secure


def _db():
    return property_database_path().resolve()


def _require_staff(request: Request) -> str:
    cookie, _ = _cookie()
    try:
        username = staff_store(_db()).username(request.cookies.get(cookie))
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Staff access is temporarily unavailable.") from error
    if username is None:
        raise HTTPException(401, "Sign in to review properties.")
    return username


def _peer(request: Request) -> str:
    try:
        address = ipaddress.ip_address(request.client.host if request.client else "")
    except ValueError:
        return "unknown"
    if isinstance(address, ipaddress.IPv6Address):
        if address.ipv4_mapped:
            return str(address.ipv4_mapped)
        return str(ipaddress.IPv6Network((address, 64), strict=False))
    return str(address)


def _limited(error: RateLimited, message: str) -> HTTPException:
    return HTTPException(429, message, headers={"Retry-After": str(error.retry_after)})


def charge_submission(request: Request, analysis_id: str) -> None:
    path = _db()
    property_store(path)
    charge(
        connect_property_database(path),
        (
            ("submission-client", _peer(request), 12),
            ("submission-analysis", analysis_id, 5),
            ("submission-global", "all", 80),
        ),
    )


@router.get("/session")
def session(request: Request) -> StaffSession:
    cookie, _ = _cookie()
    try:
        store = staff_store(_db())
        username = store.username(request.cookies.get(cookie))
        return StaffSession(enabled=username is not None or store.ready(), username=username)
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Staff access is temporarily unavailable.") from error


@router.post("/session", dependencies=[Depends(require_staff_origin)])
def sign_in(request: Request, response: Response, body: StaffLogin) -> StaffSession:
    cookie, secure = _cookie()
    peer = _peer(request)
    path = _db()
    try:
        store = staff_store(path)
        charge(
            connect_property_database(path),
            (
                ("staff-client", peer, 8),
                ("staff-client-account", peer + ":" + body.username, 5),
                ("staff-global", "all", 80),
            ),
        )
        token = store.sign_in(
            body.username, body.password.get_secret_value(), request.cookies.get(cookie)
        )
    except RateLimited as error:
        log_denial(error, "staff_sign_in")
        raise _limited(error, "Too many sign-in attempts. Try again later.") from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Staff access is temporarily unavailable.") from error
    if token is None:
        raise HTTPException(401, "The username or password is incorrect.")
    response.set_cookie(
        cookie, token, max_age=SESSION_AGE, httponly=True, secure=secure, samesite="strict"
    )
    return StaffSession(enabled=True, username=body.username)


@router.delete("/session", dependencies=[Depends(require_staff_origin)])
def sign_out(request: Request, response: Response) -> StaffSession:
    cookie, secure = _cookie()
    try:
        store = staff_store(_db())
        store.sign_out(request.cookies.get(cookie))
        enabled = store.ready()
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Staff access is temporarily unavailable.") from error
    response.delete_cookie(cookie, httponly=True, secure=secure, samesite="strict")
    return StaffSession(enabled=enabled)


@router.get("/properties", dependencies=[Depends(_require_staff)])
def moderation_queue(status: Annotated[ReviewStatus, Query()] = "pending") -> list[QueueEntry]:
    try:
        return [QueueEntry.model_validate(row) for row in property_store(_db()).queue(status)]
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Could not load the moderation queue.") from error


@router.get("/properties/{id_}", dependencies=[Depends(_require_staff)])
def moderation_details(id_: ListingID) -> ReviewDetails:
    try:
        details = property_store(_db()).show(id_)
    except ValueError as error:
        raise HTTPException(404, "This property submission was not found.") from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Could not load the property submission.") from error
    return ReviewDetails.model_validate(details)


@router.post("/properties/{id_}/review", dependencies=[Depends(require_staff_origin)])
def moderate(
    id_: ListingID,
    body: ReviewRequest,
    username: Annotated[str, Depends(_require_staff)],
) -> ReviewDetails:
    try:
        store = property_store(_db())
        store.review(
            id_,
            body.action,
            body.note,
            body.availability,
            reviewer=username,
            expected=(body.expected_status, body.expected_reviewed_at),
            field_check=body.field_check,
        )
        return ReviewDetails.model_validate(store.show(id_))
    except ReviewConflict as error:
        raise HTTPException(409, str(error)) from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Could not save the property review.") from error


@router.get("/property-sources", dependencies=[Depends(_require_staff)])
def property_sources() -> list[PartnerSource]:
    try:
        return active_sources(_db())
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Could not load authorized partner sources.") from error


@router.post("/property-feeds/import", dependencies=[Depends(require_staff_origin)])
def import_property_feed(
    body: FeedBatch, username: Annotated[str, Depends(_require_staff)]
) -> ImportReport:
    try:
        return import_batch(_db(), body, username)
    except SourceUnavailable as error:
        raise HTTPException(403, str(error)) from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Could not import the partner batch.") from error
