import asyncio
import logging
import os
import sqlite3
from contextlib import asynccontextmanager, suppress
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from pydantic import ValidationError
from starlette.concurrency import run_in_threadpool

from .analysis_context import (
    PRUNE_INTERVAL,
    AnalysisContext,
    AnalysisPayloadTooLarge,
    SharedAnalysisContext,
)
from .business_profiles import local_business_profile
from .evidence_questions import EvidenceAnswer, EvidenceQuestion, answer_question
from .locations import exact_location, get_location, prompt_location_match, search_locations
from .models import Analysis, AnalysisRequest, Extraction, Location, RequirementPrompt
from .nearby import in_india
from .openrouter_requirements import extract_with_openrouter
from .property_limits import RateLimited, log_denial
from .property_listings import (
    DuplicateProperty,
    ListingScope,
    PropertySubmission,
    SubmissionReceipt,
    VerifiedProperty,
    in_listing_scope,
    property_database_path,
    property_store,
)
from .provider import OverpassProvider
from .requirements import extract_requirements
from .scoring import score
from .staff_routes import charge_submission
from .staff_routes import router as staff_router
from .street_photos import StreetPhotoProvider, StreetPhotoResult

LOG = logging.getLogger(__name__)


def configured_analysis_context() -> AnalysisContext | SharedAnalysisContext:
    configured = os.getenv("BIZSPOT_ANALYSIS_DB", "").strip()
    if not configured:
        return AnalysisContext()
    path = Path(configured).resolve()
    if path == property_database_path().resolve():
        raise RuntimeError("Use separate files for BIZSPOT_ANALYSIS_DB and BIZSPOT_PROPERTY_DB.")
    return SharedAnalysisContext(path)


analysis_context = configured_analysis_context()


async def prune_shared_analyses(context: SharedAnalysisContext) -> None:
    while True:
        try:
            await run_in_threadpool(context.prune)
        except (OSError, sqlite3.Error):
            LOG.warning("Could not remove expired shared analysis references.")
        await asyncio.sleep(PRUNE_INTERVAL)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not isinstance(analysis_context, SharedAnalysisContext):
        yield
        return
    task = asyncio.create_task(prune_shared_analyses(analysis_context))
    try:
        yield
    finally:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


app = FastAPI(title="BizSpot AI", version="0.1.0", max_body_size=8192, lifespan=lifespan)
app.include_router(staff_router)
provider = OverpassProvider()
photo_provider = StreetPhotoProvider()


async def remember_analysis(result: Analysis) -> Analysis:
    try:
        return await run_in_threadpool(analysis_context.remember, result)
    except (OSError, sqlite3.Error, AnalysisPayloadTooLarge):
        LOG.warning("Could not retain an analysis reference.")
        return result


def find_analysis(analysis_id: str) -> Analysis | None:
    try:
        return analysis_context.get(analysis_id)
    except (OSError, sqlite3.Error, ValidationError) as error:
        LOG.warning("Could not read a shared analysis reference.")
        raise HTTPException(
            503, "Analysis follow-ups are temporarily unavailable. Try again."
        ) from error


def evidence_provider() -> OverpassProvider:
    return provider


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/v1/locations")
def locations(q: Annotated[str, Query(min_length=2, max_length=80)]) -> list[Location]:
    return search_locations(q)


def street_photo_provider() -> StreetPhotoProvider:
    return photo_provider


@app.get("/v1/street-photos")
async def street_photos(
    latitude: Annotated[float, Query(ge=-90, le=90)],
    longitude: Annotated[float, Query(ge=-180, le=180)],
    photos: Annotated[StreetPhotoProvider, Depends(street_photo_provider)],
) -> StreetPhotoResult:
    return await photos.nearby((longitude, latitude))


@app.post("/v1/requirements")
async def requirements(body: RequirementPrompt) -> Extraction:
    assisted = await extract_with_openrouter(body.text)
    if assisted is not None:
        if assisted.requirements.category is None and assisted.business_profile is None:
            assisted.business_profile = local_business_profile(body.text)
        return assisted
    parsed = extract_requirements(body.text)
    return Extraction(
        requirements=parsed,
        business_profile=local_business_profile(body.text) if parsed.category is None else None,
        location=get_location(parsed.location_id) if parsed.location_id else None,
        unresolved_location=parsed.location_id is None and prompt_location_match(body.text)[1],
    )


@app.post("/v1/analysis")
async def analysis(
    body: AnalysisRequest,
    overpass: Annotated[OverpassProvider, Depends(evidence_provider)],
) -> Analysis:
    profile = body.business_profile
    if (body.category is None) == (profile is None):
        raise HTTPException(422, "Choose one business profile or preset category.")
    category = body.category or "custom"
    if body.nearby is not None:
        nearby = body.nearby
        if body.location_id is not None or body.city:
            raise HTTPException(422, "Choose one location mode and a supported business category.")
        if not in_india(nearby.center):
            raise HTTPException(
                422, "Nearby analysis covers India. Search for an Indian place to continue."
            )
        if nearby.accuracy_m is not None and nearby.accuracy_m > nearby.radius_km * 1_000:
            raise HTTPException(
                422,
                "Your device location is too approximate. Increase the radius or search for a place.",
            )
        dataset = (
            await overpass.fetch_nearby(nearby, profile=profile)
            if profile is not None
            else await overpass.fetch_nearby(nearby)
        )
        result = score(category, dataset, search=nearby, business_profile=profile)
        return await remember_analysis(result)

    place = (
        get_location(body.location_id)
        if body.location_id is not None
        else exact_location(body.city or "")
    )
    if place is None:
        raise HTTPException(422, "Choose a location in India and a supported business category.")
    if body.location_id is not None and body.city and body.city.casefold() != place.name.casefold():
        raise HTTPException(422, "The location ID and city name must identify the same place.")
    dataset = (
        await overpass.fetch(place, profile=profile)
        if profile is not None
        else await overpass.fetch(place)
    )
    result = score(category, dataset, place, business_profile=profile)
    return await remember_analysis(result)


@app.post("/v1/analysis-questions")
async def analysis_question(body: EvidenceQuestion) -> EvidenceAnswer:
    result = await run_in_threadpool(find_analysis, body.analysis_id)
    if result is None:
        raise HTTPException(
            404, "This analysis has expired. Run the analysis again to ask a question."
        )
    return await answer_question(result, body)


def listing_analysis(scope: ListingScope) -> Analysis:
    result = find_analysis(scope.analysis_id)
    if result is None:
        raise HTTPException(
            404, "This analysis has expired. Run it again to view or submit properties."
        )
    return result


def load_verified_properties(result: Analysis) -> list[VerifiedProperty]:
    return property_store(property_database_path().resolve()).public(result)


def save_property_submission(body: PropertySubmission) -> SubmissionReceipt:
    return property_store(property_database_path().resolve()).submit(body)


@app.post("/v1/property-listings/search")
async def property_listings(scope: ListingScope) -> list[VerifiedProperty]:
    result = await run_in_threadpool(listing_analysis, scope)
    try:
        return await run_in_threadpool(load_verified_properties, result)
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Property listings could not be loaded. Try again.") from error


@app.post("/v1/property-listings", status_code=201)
async def submit_property(body: PropertySubmission, request: Request) -> SubmissionReceipt:
    result = await run_in_threadpool(listing_analysis, body)
    if not in_listing_scope(body.position, result) or not in_india(body.position):
        raise HTTPException(
            422, "Enter the property's coordinates inside the current search area in India."
        )
    try:
        await run_in_threadpool(charge_submission, request, body.analysis_id)
        return await run_in_threadpool(save_property_submission, body)
    except RateLimited as error:
        log_denial(error, "property_submission")
        raise HTTPException(
            429,
            "Too many property submissions. Try again later.",
            headers={"Retry-After": str(error.retry_after)},
        ) from error
    except DuplicateProperty as error:
        raise HTTPException(
            409, "A submission for this unit address and PIN code is already on file."
        ) from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "The property could not be saved. Try again.") from error
