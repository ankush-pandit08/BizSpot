export const EXAMPLE =
  "I want to open a café with an investment of ₹8 lakh and a monthly rent budget of ₹30,000. My target customers are students and working professionals.";

export const CATEGORIES = {
  cafe: "Café",
  pharmacy: "Pharmacy",
  grocery: "Grocery store",
} as const;

export const PUNE_CAFE_DEMO_PATH = "/discover?demo=pune-cafe#search-setup";
export const PUNE_CAFE_DEMO_PLACE: Location = {
  id: 1259229,
  name: "Pune",
  region: "Maharashtra",
  district: "Pune Division",
  center: [73.85535, 18.51957],
};

export const INDIA_BOUNDS: MapBounds = [67, 6, 98, 37];
export type MapBounds = [number, number, number, number];
export type Location = {
  id: number;
  name: string;
  region: string;
  district?: string | null;
  center: Position;
};
type LocationLabel = Pick<Location, "name" | "region" | "district">;

export function locationContext({ district, region }: LocationLabel) {
  if (!district || district === region) return region;
  const label = /\bdistrict\b|\bdivision$/i.test(district)
    ? district
    : district + " district";
  return label + ", " + region;
}

export function locationLabel(place: LocationLabel) {
  return place.name + ", " + locationContext(place);
}

export type Category = keyof typeof CATEGORIES;
export function isCategory(value: unknown): value is Category {
  return typeof value === "string" && Object.hasOwn(CATEGORIES, value);
}
export type AnalysisCategory = Category | "custom";
export const CUSTOMER_PLACES = {
  campus: "Colleges and universities",
  school: "Schools",
  health: "Healthcare facilities",
  office: "Offices",
  market: "Markets",
  retail: "Shopping centres",
} as const;
export type CustomerPlace = keyof typeof CUSTOMER_PLACES;
export const PRESET_CUSTOMER_PLACES: Record<
  Category,
  readonly CustomerPlace[]
> = {
  cafe: ["campus", "office"],
  pharmacy: ["health"],
  grocery: ["school", "campus"],
};

export type BusinessProfile = {
  name: string;
  competitor_tags: { key: string; value: string }[];
  customer_places: CustomerPlace[];
};
export type Position = [number, number];

const indianTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export function evidenceDate(value: string): string {
  return indianTime.format(new Date(value)) + " IST";
}

export type Requirements = {
  city: string | null;
  location_id: number | null;
  category: Category | null;
  investment_inr: number | null;
  monthly_rent_inr: number | null;
  target_customers: string | null;
  property_sqft: number | null;
  parking_required: boolean | null;
  accessibility: string | null;
};

export type Point = {
  id: string;
  name: string | null;
  category: string;
  coordinates: Position;
  source_url: string;
};

export type Area = {
  id: string;
  name: string;
  center: Position;
  boundary: Position[];
  landmark?: string | null;
  distance_m?: number | null;
  suitability: number | null;
  confidence: "limited" | "insufficient";
  coverage: number;
  competitor_count: number | null;
  anchor_count: number | null;
  reason: string;
  factors: {
    key: string;
    label: string;
    value: number | null;
    weight: number;
    explanation: string;
    evidence_ids: string[];
  }[];
};

export const PARTIAL_COVERAGE_NOTE =
  "Saved map data covers part of your search area. Areas without full local coverage remain unranked.";

export type Analysis = {
  analysis_id?: string | null;
  status: "complete" | "limited" | "unavailable";
  ranking_limit?:
    | "stale_evidence"
    | "incomplete_coverage"
    | "empty_sample"
    | "insufficient_evidence"
    | null;
  city: string;
  location: Location | (LocationLabel & { id: null; center: Position });
  nearby_radius_km?: number | null;
  partial_coverage?: boolean;
  bounds: [number, number, number, number];
  category: AnalysisCategory;
  business_profile?: BusinessProfile | null;
  version: string;
  areas: Area[];
  points: Point[];
  listing_message: string;
  source: {
    name: string;
    url: string;
    license: string;
    provider_url?: string | null;
    retrieved_at: string;
    dataset_timestamp: string;
    geographic_bounds: [number, number, number, number];
    state: "live" | "cached" | "snapshot";
    sample_size: number;
    limitations: string;
  } | null;
};

export function unrankedAnalysisMessage(analysis: Analysis) {
  if (analysis.status === "unavailable")
    return "Map evidence was unavailable for this analysis. No areas received a score.";

  const limit =
    analysis.ranking_limit ??
    (analysis.source?.sample_size === 0 ? "empty_sample" : null);
  switch (limit) {
    case "stale_evidence":
      return "The available map data is too old to score any areas.";
    case "incomplete_coverage":
      return "The saved map data doesn’t fully cover any area in this search. No areas were scored.";
    case "empty_sample":
      return "This map sample has no mapped places for this search. No areas were scored.";
    case "insufficient_evidence":
      return "The map shows too little information about nearby customer locations or similar businesses to score any areas.";
    default:
      return "There isn’t enough recent map data to score any areas here.";
  }
}

export function businessLabel(analysis: Analysis) {
  return analysis.category === "custom"
    ? (analysis.business_profile?.name ?? "Custom business")
    : CATEGORIES[analysis.category];
}

export const EMPTY_REQUIREMENTS: Requirements = {
  city: null,
  location_id: null,
  category: null,
  investment_inr: null,
  monthly_rent_inr: null,
  target_customers: null,
  property_sqft: null,
  parking_required: null,
  accessibility: null,
};

export async function apiPost<T>(
  route:
    | "requirements"
    | "analysis"
    | "analysis-questions"
    | "property-listings"
    | "property-listings/search",
  body: object,
  signal?: AbortSignal,
): Promise<T> {
  const timeout = AbortSignal.timeout(30_000);
  const response = await fetch("/api/v1/" + route, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) {
    if (route.startsWith("property-listings")) {
      const payload = await response.json().catch(() => null);
      throw new Error(
        typeof payload?.detail === "string"
          ? payload.detail
          : response.status === 422
            ? "Check the address, coordinates, prices, consent and HTTPS links."
            : "The property service is temporarily unavailable. Try again.",
      );
    }
    if (route === "analysis-questions" && response.status === 404) {
      throw new Error(
        "This analysis has expired. Run the analysis again to ask a question.",
      );
    }
    if (response.status === 422) {
      const payload = await response.json().catch(() => null);
      throw new Error(
        typeof payload?.detail === "string"
          ? payload.detail
          : "Check the selected location, business category, and budget fields.",
      );
    }
    throw new Error(
      "The analysis service is temporarily unavailable. Please try again.",
    );
  }
  return response.json() as Promise<T>;
}
