import math
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime

from .locations import KALYAN_ID, kalyan, scoring_bounds
from .models import (
    Analysis,
    AnalysisCategory,
    Area,
    BusinessProfile,
    Category,
    Factor,
    Location,
    NearbyLocation,
    NearbySearch,
    Poi,
    RankingLimit,
)
from .nearby import (
    EVIDENCE_RADIUS_METRES,
    bounds_around,
    covers_bounds,
    distance_metres,
    in_india,
    nearby_bounds,
)
from .provider import Dataset

VERSION = "kalyan-grid-v2"
ROWS = 8
COLUMNS = 9
MIN_COVERAGE = 70


@dataclass(frozen=True)
class Profile:
    anchors: frozenset[str]
    anchor_target: int
    competition_capacity: int


PROFILES: dict[Category, Profile] = {
    "cafe": Profile(frozenset({"campus", "office"}), 4, 8),
    "pharmacy": Profile(frozenset({"health"}), 6, 10),
    "grocery": Profile(frozenset({"school", "campus"}), 4, 9),
}


def _nearby(points: list[Poi], longitude: float, latitude: float) -> list[Poi]:
    return [
        point
        for point in points
        if distance_metres((longitude, latitude), point.coordinates) <= EVIDENCE_RADIUS_METRES
    ]


def _factors(
    points: list[Poi] | None, profile: Profile, category: AnalysisCategory
) -> list[Factor]:
    anchors = [point for point in points or [] if point.category in profile.anchors]
    competition = [point for point in points or [] if point.category == category]
    transit = [point for point in points or [] if point.category == "transport"]
    anchor_count, competitor_count = len(anchors), len(competition)
    cluster = max(0.0, 1.0 - abs(competitor_count - 2) / profile.competition_capacity)
    return [
        Factor(
            key="demand",
            label="Places that may bring customers",
            weight=0.45,
            value=min(anchor_count / profile.anchor_target, 1) if anchors else None,
            evidence_ids=[point.id for point in anchors],
            explanation="Nearby mapped facilities suggest where potential customers might be. Actual foot traffic is unknown.",
        ),
        Factor(
            key="competition",
            label="Similar businesses on the map",
            weight=0.30,
            value=round(cluster, 3) if competition else None,
            evidence_ids=[point.id for point in competition],
            explanation=(
                "A few similar businesses can signal local activity. The map can miss businesses."
                if competition
                else "No similar businesses are recorded nearby. The actual number is unknown."
            ),
        ),
        Factor(
            key="access",
            label="Public transit",
            weight=0.15,
            value=min(len(transit) / 3, 1) if transit else None,
            evidence_ids=[point.id for point in transit],
            explanation="Counts mapped bus and rail stops within 600 metres in a straight line.",
        ),
        Factor(
            key="rent",
            label="Rent affordability",
            weight=0.10,
            value=None,
            explanation="Rent is unknown. Confirm local rents separately.",
        ),
    ]


def _ranking_reason(
    dataset: Dataset | None,
    covered: bool,
    fresh_enough: bool,
    factors: list[Factor],
    eligible: bool,
) -> str:
    if dataset is None:
        return "Map data could not be loaded for this location."
    if not covered:
        return "Saved map data does not fully cover the area within 600 metres of this cell."
    if not fresh_enough:
        return "The available map data is older than seven days."
    if not dataset.points:
        return "This map sample has no mapped places matching this analysis."
    if eligible:
        return "The map shows both potential customer locations and similar businesses nearby."
    if factors[0].value is None:
        return "The map has too little information about nearby places that may bring customers."
    return "The map has too little information about similar businesses nearby."


def score(
    category: AnalysisCategory,
    dataset: Dataset | None,
    location: Location | None = None,
    *,
    search: NearbySearch | None = None,
    business_profile: BusinessProfile | None = None,
    as_of: datetime | None = None,
) -> Analysis:
    if search:
        place = NearbyLocation(center=search.center)
        bounds = nearby_bounds(search)
        if dataset:
            points = [point for point in dataset.points if in_india(point.coordinates)]
            dataset = Dataset(
                points, dataset.source.model_copy(update={"sample_size": len(points)})
            )
    else:
        place = location or kalyan()
        bounds = scoring_bounds(place)
    south, west, north, east = bounds
    dy, dx = (north - south) / ROWS, (east - west) / COLUMNS
    if category == "custom":
        if business_profile is None:
            raise ValueError("Custom scoring requires a business profile")
        profile = Profile(frozenset(business_profile.customer_places), 4, 8)
    else:
        profile = PROFILES[category]
    areas: list[Area] = []
    partial_coverage = False
    has_covered_cell = False
    now = as_of or datetime.now(UTC)
    fresh_enough = bool(dataset and now <= dataset.rankable_until)
    for row in range(ROWS):
        for column in range(COLUMNS):
            left, bottom = west + column * dx, south + row * dy
            right, top = left + dx, bottom + dy
            longitude, latitude = left + dx / 2, bottom + dy / 2
            center = (longitude, latitude)
            distance = distance_metres(search.center, center) if search else None
            if search and (distance > search.radius_km * 1_000 or not in_india(center)):
                continue
            covered = dataset is None or covers_bounds(
                dataset.source.geographic_bounds, bounds_around(center, EVIDENCE_RADIUS_METRES)
            )
            partial_coverage |= not covered
            has_covered_cell |= covered
            nearby = _nearby(dataset.points, longitude, latitude) if dataset and covered else None
            factors = _factors(nearby, profile, category)
            supported = [factor for factor in factors if factor.value is not None]
            weight = sum(factor.weight for factor in supported)
            coverage = round(weight * 100)
            eligible = (
                covered
                and fresh_enough
                and coverage >= MIN_COVERAGE
                and factors[0].value is not None
                and factors[1].value is not None
            )
            suitability = (
                round(
                    100 * sum(factor.weight * (factor.value or 0) for factor in supported) / weight
                )
                if eligible
                else None
            )
            evidence_ids = {id_ for factor in supported for id_ in factor.evidence_ids}
            landmark = min(
                (point for point in nearby or [] if point.name and point.id in evidence_ids),
                key=lambda point: math.hypot(
                    (point.coordinates[0] - longitude) * math.cos(math.radians(latitude)),
                    point.coordinates[1] - latitude,
                ),
                default=None,
            )
            cell = f"{chr(65 + ROWS - row - 1)}{column + 1}"
            areas.append(
                Area(
                    id=cell,
                    name=f"Grid cell {cell}",
                    center=center,
                    distance_m=round(distance) if distance is not None else None,
                    landmark=landmark.name if landmark else None,
                    boundary=[
                        (left, bottom),
                        (right, bottom),
                        (right, top),
                        (left, top),
                        (left, bottom),
                    ],
                    suitability=suitability,
                    confidence="limited" if eligible else "insufficient",
                    coverage=coverage,
                    factors=factors,
                    competitor_count=len(factors[1].evidence_ids) if nearby is not None else None,
                    anchor_count=len(factors[0].evidence_ids) if nearby is not None else None,
                    reason=_ranking_reason(dataset, covered, fresh_enough, factors, eligible),
                )
            )
    areas.sort(
        key=lambda area: (
            area.suitability is None,
            -(area.suitability if area.suitability is not None else 0),
            -area.coverage,
            area.distance_m or 0,
            area.id,
        )
    )
    status = (
        "unavailable"
        if dataset is None
        else ("complete" if any(area.suitability is not None for area in areas) else "limited")
    )
    ranking_limit: RankingLimit | None = None
    if dataset is not None and status == "limited":
        if not fresh_enough:
            ranking_limit = "stale_evidence"
        elif partial_coverage and not has_covered_cell:
            ranking_limit = "incomplete_coverage"
        elif not dataset.points:
            ranking_limit = "empty_sample"
        else:
            ranking_limit = "insufficient_evidence"
    return Analysis(
        status=status,
        ranking_limit=ranking_limit,
        city=place.name,
        location=place,
        bounds=bounds,
        category=category,
        business_profile=business_profile,
        version="custom-grid-v1"
        if business_profile
        else "nearby-grid-v2"
        if search
        else VERSION
        if place.id == KALYAN_ID
        else "india-grid-v2",
        nearby_radius_km=search.radius_km if search else None,
        partial_coverage=partial_coverage,
        source=dataset.source if dataset else None,
        areas=areas,
        points=dataset.points if dataset else [],
    )


CELL_EVIDENCE_STATES = (
    "ranked",
    "unavailable",
    "stale",
    "outside_coverage",
    "empty_sample",
    "missing_both",
    "missing_customer_places",
    "missing_similar_businesses",
)


def _cell_evidence_counts(analysis: Analysis, dataset: Dataset | None, as_of: datetime) -> dict:
    counts = Counter(dict.fromkeys(CELL_EVIDENCE_STATES, 0))
    for area in analysis.areas:
        if area.suitability is not None:
            state = "ranked"
        elif dataset is None:
            state = "unavailable"
        elif as_of > dataset.rankable_until:
            state = "stale"
        elif area.anchor_count is None:
            state = "outside_coverage"
        elif not dataset.points:
            state = "empty_sample"
        elif not area.anchor_count and not area.competitor_count:
            state = "missing_both"
        elif not area.anchor_count:
            state = "missing_customer_places"
        else:
            state = "missing_similar_businesses"
        counts[state] += 1
    return dict(counts)


def audit_categories(
    dataset: Dataset | None, place: Location, as_of: datetime
) -> dict[Category, dict]:
    categories = {}
    for category in PROFILES:
        analysis = score(category, dataset, place, as_of=as_of)
        categories[category] = {
            "status": analysis.status,
            "scoring_version": analysis.version,
            "ranked_cells": sum(area.suitability is not None for area in analysis.areas),
            "total_cells": len(analysis.areas),
            "ranking_limit": analysis.ranking_limit,
            "cell_evidence": _cell_evidence_counts(analysis, dataset, as_of),
        }
    return categories
