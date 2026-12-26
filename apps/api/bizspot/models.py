from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .map_tags import ALIASES, BUSINESS_TAGS

Category = Literal["cafe", "pharmacy", "grocery"]
AnalysisCategory = Literal["cafe", "pharmacy", "grocery", "custom"]
Anchor = Literal["campus", "school", "health", "office", "market", "retail"]
BusinessTagKey = Literal["shop", "amenity", "craft", "leisure", "tourism", "office", "healthcare"]
Position = tuple[float, float]


class Location(BaseModel):
    id: int
    name: str
    region: str
    district: str | None = None
    center: Position
    population: int = Field(exclude=True)


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class BusinessTag(RequestModel):
    key: BusinessTagKey
    value: str = Field(pattern=r"^[a-z0-9][a-z0-9_]{0,39}$")

    @model_validator(mode="after")
    def use_known_tag(self):
        self.value = ALIASES.get((self.key, self.value), self.value)
        if self.value not in BUSINESS_TAGS[self.key]:
            raise ValueError("Choose a documented comparable-business map tag")
        return self


class BusinessProfile(RequestModel):
    name: str = Field(min_length=2, max_length=80)
    competitor_tags: list[BusinessTag] = Field(min_length=1, max_length=4)
    customer_places: list[Anchor] = Field(min_length=1, max_length=6)

    def criteria_key(self) -> tuple:
        return (
            tuple(sorted({(tag.key, tag.value) for tag in self.competitor_tags})),
            tuple(sorted(set(self.customer_places))),
        )


class RequirementPrompt(RequestModel):
    text: str = Field(min_length=3, max_length=600)


class Requirements(RequestModel):
    location_id: int | None = Field(default=None, gt=0)
    city: str | None = Field(default=None, max_length=200)
    category: Category | None = None
    investment_inr: int | None = Field(default=None, ge=1, le=1_000_000_000)
    monthly_rent_inr: int | None = Field(default=None, ge=1, le=10_000_000)
    target_customers: str | None = Field(default=None, max_length=120)
    property_sqft: int | None = Field(default=None, ge=1, le=1_000_000)
    parking_required: bool | None = None
    accessibility: str | None = Field(default=None, max_length=120)


class NearbySearch(RequestModel):
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    radius_km: int = Field(default=3, ge=1, le=5, strict=True)
    accuracy_m: float | None = Field(default=None, ge=0, allow_inf_nan=False)

    @property
    def center(self) -> Position:
        return (self.longitude, self.latitude)


class AnalysisRequest(Requirements):
    nearby: NearbySearch | None = None
    business_profile: BusinessProfile | None = None


class NearbyLocation(BaseModel):
    id: None = None
    name: Literal["My location"] = "My location"
    region: Literal["India"] = "India"
    center: Position


class Extraction(BaseModel):
    requirements: Requirements
    business_profile: BusinessProfile | None = None
    location: Location | None
    unresolved_location: bool = False
    method: Literal["openrouter", "local_rules"] = "local_rules"


class Poi(BaseModel):
    id: str
    name: str | None
    category: str
    coordinates: Position
    source_url: str


class EvidenceSource(BaseModel):
    name: str = "OpenStreetMap contributors"
    url: str = "https://www.openstreetmap.org/copyright"
    provider_url: str | None
    license: str = "ODbL 1.0"
    retrieved_at: datetime
    dataset_timestamp: datetime
    observation_date: None = None
    geographic_bounds: tuple[float, float, float, float]
    sample_size: int
    verification: Literal["community_mapped"] = "community_mapped"
    state: Literal["live", "cached", "snapshot"]
    limitations: str = (
        "Community mapping varies by area and category. "
        "Counts describe the returned dataset and opening status is unverified."
    )


class Factor(BaseModel):
    key: str
    label: str
    value: float | None
    weight: float
    explanation: str
    evidence_ids: list[str] = Field(default_factory=list)


class Area(BaseModel):
    id: str
    name: str
    center: Position
    landmark: str | None = None
    distance_m: int | None = None
    boundary: list[Position]
    suitability: int | None
    confidence: Literal["limited", "insufficient"]
    coverage: int
    factors: list[Factor]
    competitor_count: int | None
    anchor_count: int | None
    reason: str


RankingLimit = Literal[
    "stale_evidence", "incomplete_coverage", "empty_sample", "insufficient_evidence"
]


class Analysis(BaseModel):
    analysis_id: str | None = None
    status: Literal["complete", "limited", "unavailable"]
    ranking_limit: RankingLimit | None = None
    city: str
    location: Location | NearbyLocation
    nearby_radius_km: int | None = None
    partial_coverage: bool = False
    bounds: tuple[float, float, float, float]
    category: AnalysisCategory
    business_profile: BusinessProfile | None = None
    version: str
    source: EvidenceSource | None
    areas: list[Area]
    points: list[Poi]
    listing_message: str = "No verified listings are currently available from connected sources."
