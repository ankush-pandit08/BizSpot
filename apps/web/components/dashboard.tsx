"use client";

import {
  ArrowDown,
  ArrowRight,
  Camera,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Database,
  FileText,
  LocateFixed,
  MapPin,
  SlidersHorizontal,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import {
  apiPost,
  CATEGORIES,
  CUSTOMER_PLACES,
  businessLabel,
  type BusinessProfile,
  type CustomerPlace,
  INDIA_BOUNDS,
  EMPTY_REQUIREMENTS,
  EXAMPLE,
  evidenceDate,
  locationLabel,
  PARTIAL_COVERAGE_NOTE,
  PROMPT_KEY,
  unrankedAnalysisMessage,
  type Analysis,
  type Area,
  type Category,
  type Location,
  type MapBounds,
  type Point,
  type Requirements,
} from "@/lib/pilot";
import {
  DEFAULT_RADIUS_KM,
  RADIUS_OPTIONS,
  distanceLabel,
  getDeviceLocation,
  nearbyMapBounds,
  type DeviceLocation,
  type NearbySearch,
} from "@/lib/nearby";
import { LocationSearch } from "./location-search";
import { PilotMap } from "./pilot-map";
import { LocationPhotos } from "./location-photos";
import type { PhotoTarget } from "@/lib/street-photos";
import type { Appearance } from "@/lib/map-appearance";
import { DecisionLab } from "./decision-lab";
import { EvidenceQuestions } from "./evidence-questions";
import { PropertyListings } from "./property-listings";
import { AnalysisReport } from "./analysis-report";
import { OnSiteCheckForm, SavedOnSiteChecks } from "./on-site-check";
import {
  checkKey,
  readVisit,
  savedVisitsSnapshot,
  serverVisitsSnapshot,
  subscribeToVisits,
  visitMapCriteria,
  type SiteVisit,
} from "@/lib/on-site-check";

const poiLabel: Record<string, string> = {
  ...CATEGORIES,
  campus: "Campus",
  school: "School",
  health: "Healthcare",
  transport: "Public transit",
  custom: "Similar business",
  market: "Market",
  retail: "Shopping centre",
  office: "Office",
};
const numberValue = (value: string) => (value ? Number(value) : null);

function analysisResultMessage(
  result: Analysis | undefined,
  rankedCount: number,
) {
  switch (result?.status) {
    case "unavailable":
      return "We couldn’t load map data for this place. No areas were scored. You can try the analysis again.";
    case "limited":
      return (
        unrankedAnalysisMessage(result) +
        (result.source &&
        result.source.sample_size > 0 &&
        result.areas.length > 0
          ? " Select an unranked area to review its map evidence."
          : "")
      );
    case "complete":
      return `${rankedCount === 1 ? "1 area scored." : rankedCount + " areas scored."} Select an area to review its map evidence.`;
    default:
      return "";
  }
}

function EvidenceRecordLinks({ records }: { records: Point[] }) {
  if (records.length === 0) return null;
  return (
    <ul>
      {records.map((point) => (
        <li key={point.id}>
          <a href={point.source_url} target="_blank" rel="noreferrer">
            {point.name ??
              "Unnamed · " +
                (poiLabel[point.category] || point.category) +
                " · " +
                point.id}
          </a>
        </li>
      ))}
    </ul>
  );
}

function SiteCheckMapRecords({
  area,
  points,
  source,
}: {
  area: Area;
  points: Map<string, Point>;
  source: Analysis["source"];
}) {
  const [longitude, latitude] = area.center.map((value) => value.toFixed(6));
  const centreLink =
    "https://www.openstreetmap.org/?mlat=" +
    latitude +
    "&mlon=" +
    longitude +
    "#map=16/" +
    latitude +
    "/" +
    longitude;
  const groups = [
    {
      key: "demand",
      label: "Potential customer locations",
      count: area.anchor_count,
    },
    {
      key: "competition",
      label: "Similar businesses",
      count: area.competitor_count,
    },
  ];

  return (
    <details className="panel visit-map-records">
      <summary>Map records to check on site</summary>
      <p>
        Check within 600 m of{" "}
        <a href={centreLink} target="_blank" rel="noreferrer">
          the area centre ({latitude}, {longitude})
        </a>
        .
      </p>
      {source && (
        <p>
          Current analysis ·{" "}
          <time dateTime={source.dataset_timestamp}>
            {evidenceDate(source.dataset_timestamp)}
          </time>{" "}
          · <a href={source.url}>{source.name}</a>
        </p>
      )}
      {groups.map(({ key, label, count }) => {
        const ids =
          area.factors.find((factor) => factor.key === key)?.evidence_ids ?? [];
        const records = ids.flatMap((id) => points.get(id) ?? []);
        return (
          <div key={key}>
            <h3>{label}</h3>
            {count == null ? (
              <p>Map count unavailable for this area.</p>
            ) : count === 0 ? (
              <p>None recorded in this map sample.</p>
            ) : (
              <>
                <p>
                  {count} mapped
                  {records.length < count &&
                    " · Some record links are unavailable."}
                </p>
                <EvidenceRecordLinks records={records} />
              </>
            )}
          </div>
        );
      })}
    </details>
  );
}

function Evidence({
  area,
  points,
  onSiteCheck,
  onPhotos,
}: {
  area: Area;
  points: Map<string, Point>;
  onSiteCheck: () => void;
  onPhotos: (opener: HTMLButtonElement) => void;
}) {
  return (
    <section className="area-evidence" aria-labelledby="area-heading">
      <header className="area-evidence-heading">
        <div>
          <h3 id="area-heading">{area.name}</h3>
          {area.landmark && (
            <p className="area-landmark">
              <MapPin aria-hidden="true" size={14} />
              <span>Near {area.landmark}</span>
            </p>
          )}
        </div>
        <div
          className={
            "score-tag" + (area.suitability === null ? " unranked" : "")
          }
        >
          <span>Map score</span>
          <strong>
            {area.suitability === null
              ? "Unranked"
              : area.suitability + " / 100"}
          </strong>
        </div>
      </header>
      <p className="area-reason">{area.reason}</p>
      <div className="area-actions">
        <button type="button" onClick={onSiteCheck}>
          <ClipboardCheck aria-hidden="true" size={15} />
          <span>On-Site Check</span>
        </button>
        <button
          type="button"
          onClick={(event) => onPhotos(event.currentTarget)}
        >
          <Camera aria-hidden="true" size={15} />
          <span>Nearby photos</span>
        </button>
      </div>
      <div className="evidence-overview">
        <h4>Map evidence</h4>
        <dl>
          <div>
            <dt>Evidence quality</dt>
            <dd>
              {area.confidence === "limited"
                ? "Map data only"
                : "Too little data"}
            </dd>
          </div>
          <div>
            <dt>Similar businesses</dt>
            <dd>
              {area.competitor_count === 0
                ? "None recorded"
                : (area.competitor_count ?? "Unknown")}
            </dd>
          </div>
          <div>
            <dt>Potential customer locations</dt>
            <dd>
              {area.anchor_count === 0
                ? "None recorded"
                : (area.anchor_count ?? "Unknown")}
            </dd>
          </div>
        </dl>
        <p>Map records may miss some places.</p>
      </div>
      {area.factors.length > 0 && (
        <div className="factors">
          <h4>Score breakdown</h4>
          {area.factors.map((factor) => (
            <details key={factor.key}>
              <summary>
                <ChevronRight aria-hidden="true" size={14} />
                <span>{factor.label}</span>
                <span className="factor-score">
                  {factor.value === null
                    ? "Unavailable"
                    : Math.round(factor.value * 100) + "/100"}
                </span>
              </summary>
              <p>
                {factor.explanation} Weight {Math.round(factor.weight * 100)}%.
              </p>
              <EvidenceRecordLinks
                records={factor.evidence_ids.flatMap(
                  (id) => points.get(id) ?? [],
                )}
              />
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

export function Dashboard() {
  const prompt = useRef<HTMLTextAreaElement>(null);
  const preferences = useRef<HTMLDetailsElement>(null);
  const [requirements, setRequirements] =
    useState<Requirements>(EMPTY_REQUIREMENTS);
  const [businessProfile, setBusinessProfile] =
    useState<BusinessProfile | null>(null);
  const [placeSelection, setPlaceSelection] = useState<{
    location: Location;
    source: "search" | "plan";
  } | null>(null);
  const place = placeSelection?.location ?? null;
  const [deviceLocation, setDeviceLocation] = useState<DeviceLocation | null>(
    null,
  );
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS_KM);
  const [unresolvedPlace, setUnresolvedPlace] = useState(false);
  const nearbyView = useMemo(
    () =>
      !place && !unresolvedPlace && deviceLocation
        ? { ...deviceLocation, radius_km: radiusKm }
        : undefined,
    [place, unresolvedPlace, deviceLocation, radiusKm],
  );
  const [completed, setCompleted] = useState<{
    analysis: Analysis;
    completedAt: string;
  } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [photoTarget, setPhotoTarget] = useState<PhotoTarget | null>(null);
  const photoOpener = useRef<HTMLElement | null>(null);
  const openLocationPhotos = useCallback(
    (target: PhotoTarget, opener: HTMLElement | null) => {
      photoOpener.current = opener;
      setPhotoTarget(target);
    },
    [],
  );

  function closeLocationPhotos() {
    setPhotoTarget(null);
    photoOpener.current?.focus({ preventScroll: true });
    photoOpener.current = null;
  }
  const [mapAppearance, setMapAppearance] = useState<Appearance>("street");
  const [reportVisit, setReportVisit] = useState<SiteVisit | null>(null);
  const reportButton = useRef<HTMLButtonElement>(null);
  const result = completed?.analysis;
  const [selected, setSelected] = useState("");
  const [checkFor, setCheckFor] = useState<Area | null>(null);
  const savedChecks = useSyncExternalStore(
    subscribeToVisits,
    savedVisitsSnapshot,
    serverVisitsSnapshot,
  );
  const sources = useRef<HTMLDetailsElement>(null);

  function revealSources() {
    if (sources.current) sources.current.open = true;
  }
  const visitHeading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState<
    | "extract"
    | "plan-location"
    | "analysis"
    | "analysis-location"
    | "location"
    | null
  >(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState<{
    scope: "plan" | "location" | "analysis";
    message: string;
  } | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [allCells, setAllCells] = useState(false);
  const area = result?.areas.find((cell) => cell.id === selected);
  const checkArea =
    checkFor && result?.areas.includes(checkFor) ? checkFor : null;
  const visitKey = result && checkArea ? checkKey(result, checkArea) : null;
  const visitAreaLabel =
    result && checkArea
      ? [
          checkArea.landmark ? "Near " + checkArea.landmark : checkArea.name,
          checkArea.landmark ? checkArea.name : null,
          businessLabel(result),
          locationLabel(result.location),
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
  const rankedAreas =
    result?.areas.filter((cell) => cell.suitability !== null) ?? [];
  const rankedCount = rankedAreas.length;
  const mapBounds = useMemo<MapBounds>(() => {
    if (result) {
      const [south, west, north, east] = result.bounds;
      return [west, south, east, north];
    }
    if (nearbyView) return nearbyMapBounds(nearbyView);
    if (!place) return INDIA_BOUNDS;
    const [lon, lat] = place.center;
    return [lon - 0.037, lat - 0.029, lon + 0.037, lat + 0.029];
  }, [nearbyView, place, result]);
  const pointIndex = useMemo(
    () => new Map(result?.points.map((point) => [point.id, point])),
    [result],
  );

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(PROMPT_KEY);
      if (saved && prompt.current) prompt.current.value = saved;
      sessionStorage.removeItem(PROMPT_KEY);
    } catch {
      // Keep the manual input available.
    }
  }, []);

  useEffect(() => {
    if (checkArea) visitHeading.current?.focus();
  }, [checkArea]);

  async function extract(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy !== null) return;
    const text = prompt.current?.value.trim();
    setNotice("");
    if (!text || text.length < 3) {
      setError({
        scope: "plan",
        message: "Describe your business or choose a category in the filters.",
      });
      return;
    }
    setError(null);
    setBusy("extract");
    try {
      const parsed = await apiPost<{
        requirements: Requirements;
        business_profile?: BusinessProfile | null;
        method: "groq" | "local_rules";
        location: Location | null;
        unresolved_location?: boolean;
      }>("requirements", { text });
      const unresolved = Boolean(parsed.unresolved_location);
      const keepSearchSelection =
        placeSelection?.source === "search" &&
        !unresolved &&
        (!parsed.location || parsed.location.id === placeSelection.location.id);
      const selection = keepSearchSelection
        ? placeSelection
        : parsed.location
          ? { location: parsed.location, source: "plan" as const }
          : null;
      setPlaceSelection(selection);
      setBusinessProfile(parsed.business_profile ?? null);
      setUnresolvedPlace(unresolved);
      setRequirements({
        ...parsed.requirements,
        city: selection?.location.name ?? null,
        location_id: selection?.location.id ?? null,
      });
      setCompleted(null);
      setSelected("");
      setShowFilters(true);
      const {
        target_customers,
        property_sqft,
        parking_required,
        accessibility,
      } = parsed.requirements;
      if (
        preferences.current &&
        (target_customers ||
          property_sqft ||
          parking_required !== null ||
          accessibility)
      ) {
        preferences.current.open = true;
      }
      setNotice(
        parsed.business_profile
          ? "Search criteria are ready for " +
              parsed.business_profile.name +
              ". Review them before running the analysis."
          : parsed.requirements.category
            ? parsed.method === "groq"
              ? "Groq filled the filters. Review them before running the analysis."
              : "Local autofill filled the filters. Review them before running the analysis."
            : "We couldn’t identify comparable businesses from this plan. Name the products or services you’ll offer, then fill the filters again.",
      );
      if (!selection && !unresolved) {
        setBusy("plan-location");
        try {
          setDeviceLocation(await getDeviceLocation(deviceLocation));
        } catch (err) {
          setDeviceLocation(null);
          setError({
            scope: "plan",
            message:
              err instanceof Error
                ? err.message
                : "We couldn’t find your location. Search for a place.",
          });
        }
      }
    } catch (err) {
      setError({
        scope: "plan",
        message:
          err instanceof Error
            ? err.message
            : "Could not read the plan. Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function useDeviceLocation() {
    setError(null);
    setBusy("location");
    try {
      const position = await getDeviceLocation();
      setDeviceLocation(position);
      setPlaceSelection(null);
      setUnresolvedPlace(false);
      setRequirements((current) => ({
        ...current,
        city: null,
        location_id: null,
      }));
      setCompleted(null);
      setSelected("");
    } catch (err) {
      setError({
        scope: "location",
        message:
          err instanceof Error
            ? err.message
            : "We couldn’t find your location.",
      });
    } finally {
      setBusy(null);
    }
  }

  async function analyze(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy !== null) return;
    setError(null);
    setNotice("");
    if (
      (!requirements.category && !businessProfile) ||
      (!place && unresolvedPlace)
    ) {
      setError({
        scope: "analysis",
        message: "Confirm the place and review the business search criteria.",
      });
      return;
    }
    setBusy(place ? "analysis" : "analysis-location");
    setCheckFor(null);
    setCompleted(null);
    setSelected("");
    try {
      const filters = {
        ...requirements,
        ...(businessProfile ? { business_profile: businessProfile } : {}),
      };
      let request: typeof filters & { nearby?: NearbySearch } = filters;
      if (!place) {
        const current = await getDeviceLocation(deviceLocation);
        setDeviceLocation(current);
        if (current.accuracy_m > radiusKm * 1_000) {
          throw new Error(
            "Your device location is too approximate. Increase the radius or search for a place.",
          );
        }
        const { latitude, longitude, accuracy_m } = current;
        const nearby = { latitude, longitude, accuracy_m, radius_km: radiusKm };
        request = { ...filters, city: null, location_id: null, nearby };
      }
      setBusy("analysis");
      const analysis = await apiPost<Analysis>("analysis", request);
      setCompleted({ analysis, completedAt: new Date().toISOString() });
      setSelected(
        analysis.areas.find((cell) => cell.suitability !== null)?.id ?? "",
      );
      setAllCells(false);
    } catch (err) {
      setError({
        scope: "analysis",
        message:
          err instanceof Error
            ? err.message
            : "Could not analyze this plan. Try again.",
      });
    } finally {
      setBusy(null);
    }
  }

  function field<K extends keyof Requirements>(key: K, value: Requirements[K]) {
    setRequirements((current) => ({ ...current, [key]: value }));
    if (key === "category") {
      setBusinessProfile(null);
      setCompleted(null);
      setSelected("");
    }
  }

  const resultMessage = analysisResultMessage(result, rankedCount);
  const canCompare = Boolean(result?.source && result.areas.length >= 2);
  const shortlist = rankedAreas.slice(0, 6);
  const showUnrankedPreview =
    result?.status === "limited" && (result.source?.sample_size ?? 0) > 0;
  const previewCells = showUnrankedPreview
    ? result.areas.slice(0, 6)
    : shortlist;
  const displayCells = allCells
    ? result?.areas
    : area && !previewCells.includes(area)
      ? [...previewCells, area]
      : previewCells;
  const dashboard = (
    <main
      id={reportOpen ? undefined : "main"}
      className="dashboard"
      hidden={reportOpen}
    >
      <div className="dashboard-heading">
        <div>
          <h1>Find an area for your business</h1>
          <p>
            <MapPin size={16} />{" "}
            {result
              ? locationLabel(result.location)
              : place
                ? locationLabel(place)
                : nearbyView
                  ? "My location · " + radiusKm + " km radius"
                  : "India"}
          </p>
        </div>
        <div className="dashboard-links">
          {completed && (
            <button
              type="button"
              ref={reportButton}
              className="text-button"
              disabled={busy !== null}
              onClick={() => {
                setReportVisit(
                  result && area ? readVisit(checkKey(result, area)) : null,
                );
                setReportOpen(true);
              }}
            >
              <FileText aria-hidden="true" size={16} /> View report
            </button>
          )}
          {canCompare && (
            <a className="text-button" href="#decision-lab">
              Compare areas
            </a>
          )}
          <a
            className="text-button"
            href="#evidence-source"
            onClick={revealSources}
          >
            <CircleHelp size={16} /> About the data
          </a>
        </div>
      </div>
      <form className="discovery-form" onSubmit={extract}>
        <label htmlFor="business-prompt">Describe your business</label>
        <textarea
          id="business-prompt"
          ref={prompt}
          maxLength={600}
          rows={3}
          aria-describedby="business-plan-help"
          placeholder="e.g. A hair salon in Pune with a monthly rent budget of ₹30,000."
        />
        <div className="discovery-footer">
          <p id="business-plan-help" className="filter-note">
            Leave the place blank to use your device location with permission.
            Autofill shares your plan with Groq when connected.
          </p>
          <div className="discovery-actions">
            <button
              type="button"
              className="text-button"
              disabled={busy !== null}
              onClick={() => {
                if (prompt.current) {
                  prompt.current.value = EXAMPLE;
                  prompt.current.focus();
                }
              }}
            >
              Use an example
            </button>
            <button
              className="button plan-submit"
              type="submit"
              aria-disabled={busy !== null || undefined}
            >
              {busy === "extract" ? "Reading plan…" : "Fill filters from plan"}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <p className="status form-feedback" role="status">
          {busy === "plan-location" ? "Finding your device location…" : notice}
        </p>
        {error?.scope === "plan" && (
          <p className="status error" role="alert">
            {error.message}
          </p>
        )}
      </form>

      <div className="workspace">
        <aside className="filters panel" aria-label="Analysis filters">
          <div className="panel-heading">
            <h2>
              <SlidersHorizontal size={17} /> Choose a location and business
            </h2>
            <button
              type="button"
              className="text-button"
              aria-controls="analysis-filters"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
            >
              {showFilters ? "Hide" : "Show"}
            </button>
          </div>
          <form
            id="analysis-filters"
            className="filters-form"
            onSubmit={analyze}
            hidden={!showFilters}
          >
            <fieldset disabled={busy !== null}>
              <LocationSearch
                selected={place}
                usingDeviceLocation={Boolean(nearbyView)}
                onDeviceLocation={useDeviceLocation}
                onSelect={(location) => {
                  setPlaceSelection({ location, source: "search" });
                  setUnresolvedPlace(false);
                  setRequirements((current) => ({
                    ...current,
                    city: location.name,
                    location_id: location.id,
                  }));
                  setCompleted(null);
                  setSelected("");
                  setError(null);
                }}
              />
              <p className="status form-feedback" role="status">
                {busy === "location" ? "Finding your device location…" : ""}
              </p>
              {error?.scope === "location" && (
                <p className="status error" role="alert">
                  {error.message}
                </p>
              )}
              {!place && (
                <label>
                  Search radius
                  <select
                    value={radiusKm}
                    onChange={(event) => {
                      setRadiusKm(Number(event.target.value));
                      setCompleted(null);
                      setSelected("");
                      setError(null);
                    }}
                  >
                    {RADIUS_OPTIONS.map((radius) => (
                      <option key={radius} value={radius}>
                        {radius} km
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {nearbyView && (
                <p className="filter-note">
                  Your location is on the map. Estimated accuracy{" "}
                  {distanceLabel(nearbyView.accuracy_m)}.
                </p>
              )}
              {!place && unresolvedPlace && (
                <p className="filter-note">
                  Confirm the place from your plan or choose to use your
                  location.
                </p>
              )}
              <label>
                Business category
                <select
                  value={
                    businessProfile ? "custom" : (requirements.category ?? "")
                  }
                  onChange={(event) =>
                    field(
                      "category",
                      (event.target.value || null) as Category | null,
                    )
                  }
                  required
                >
                  <option value="">Use a plan or choose a preset</option>
                  {businessProfile && (
                    <option value="custom">
                      {businessProfile.name} · from your plan
                    </option>
                  )}
                  {Object.entries(CATEGORIES).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              {businessProfile && (
                <details className="preferences business-criteria" open>
                  <summary>Business search criteria</summary>
                  <p className="filter-note">
                    Compare mapped businesses that match the criteria below.
                    Potential customer locations are clues about demand.
                  </p>
                  <p>
                    <strong>Similar businesses</strong> ·{" "}
                    {businessProfile.competitor_tags
                      .map(({ key, value }) => key + "=" + value)
                      .join(", ")}
                  </p>
                  <div
                    className="business-anchors"
                    role="group"
                    aria-label="Potential customer locations"
                  >
                    <p>
                      <strong>Potential customer locations</strong>
                    </p>
                    {(Object.keys(CUSTOMER_PLACES) as CustomerPlace[]).map(
                      (kind) => {
                        const selected = new Set(
                          businessProfile.customer_places,
                        );
                        return (
                          <label key={kind}>
                            <input
                              type="checkbox"
                              checked={selected.has(kind)}
                              disabled={
                                selected.size === 1 && selected.has(kind)
                              }
                              onChange={(event) => {
                                if (event.target.checked) selected.add(kind);
                                else selected.delete(kind);
                                setBusinessProfile({
                                  ...businessProfile,
                                  customer_places: [...selected],
                                });
                                setCompleted(null);
                                setSelected("");
                              }}
                            />
                            {CUSTOMER_PLACES[kind]}
                          </label>
                        );
                      },
                    )}
                  </div>
                </details>
              )}
              <label>
                Total investment (₹)
                <input
                  type="number"
                  min={1}
                  max={1000000000}
                  placeholder="e.g. 800000"
                  inputMode="numeric"
                  value={requirements.investment_inr ?? ""}
                  onChange={(event) =>
                    field("investment_inr", numberValue(event.target.value))
                  }
                />
              </label>
              <label>
                Monthly rent budget (₹)
                <input
                  type="number"
                  min={1}
                  max={10000000}
                  placeholder="e.g. 30000"
                  inputMode="numeric"
                  value={requirements.monthly_rent_inr ?? ""}
                  onChange={(event) =>
                    field("monthly_rent_inr", numberValue(event.target.value))
                  }
                />
              </label>
              <details className="preferences" ref={preferences}>
                <summary>Property and customer preferences</summary>
                <label>
                  Target customers
                  <input
                    maxLength={120}
                    placeholder="e.g. College students"
                    value={requirements.target_customers ?? ""}
                    onChange={(event) =>
                      field("target_customers", event.target.value || null)
                    }
                  />
                </label>
                <label>
                  Property size (sq ft)
                  <input
                    type="number"
                    min={1}
                    max={1000000}
                    placeholder="e.g. 650"
                    value={requirements.property_sqft ?? ""}
                    onChange={(event) =>
                      field("property_sqft", numberValue(event.target.value))
                    }
                  />
                </label>
                <label>
                  Parking
                  <select
                    value={
                      requirements.parking_required === null
                        ? ""
                        : String(requirements.parking_required)
                    }
                    onChange={(event) =>
                      field(
                        "parking_required",
                        event.target.value
                          ? event.target.value === "true"
                          : null,
                      )
                    }
                  >
                    <option value="">Choose (e.g. Optional)</option>
                    <option value="true">Required</option>
                    <option value="false">Optional</option>
                  </select>
                </label>
                <label>
                  Accessibility
                  <input
                    maxLength={120}
                    placeholder="e.g. Step-free entrance"
                    value={requirements.accessibility ?? ""}
                    onChange={(event) =>
                      field("accessibility", event.target.value || null)
                    }
                  />
                </label>
              </details>
              <p className="filter-note">
                The map checks areas around your chosen place. Your budget and
                preferences are saved here for review.
              </p>
            </fieldset>
            <button
              className="button analysis-submit"
              type="submit"
              aria-disabled={busy !== null || undefined}
              disabled={
                (!requirements.category && !businessProfile) ||
                (!place && unresolvedPlace)
              }
            >
              {busy === "analysis"
                ? "Analyzing…"
                : place
                  ? "Run analysis"
                  : "Find areas near me"}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <p className="status form-feedback" role="status">
              {busy === "analysis"
                ? "Looking up businesses and nearby places…"
                : busy === "analysis-location"
                  ? "Finding your device location…"
                  : ""}
            </p>
            {error?.scope === "analysis" && (
              <p className="status error" role="alert">
                {error.message}
              </p>
            )}
            {result && (
              <a
                className="text-button analysis-results-link"
                href="#results-heading"
              >
                Go to area results <ArrowDown size={14} aria-hidden="true" />
              </a>
            )}
          </form>
        </aside>

        <section
          id="suitability-map"
          className="map-panel panel"
          aria-label="Location suitability map"
          aria-busy={busy === "analysis"}
        >
          <div className="panel-heading">
            <h2>
              <LocateFixed size={18} /> Area map
            </h2>
            <span>
              {result?.nearby_radius_km
                ? "Within " + result.nearby_radius_km + " km"
                : result
                  ? businessLabel(result)
                  : nearbyView
                    ? "Your location and search radius"
                    : "India location search"}
            </span>
          </div>
          <div className="map-region">
            <PilotMap
              key={mapBounds.join(",")}
              bounds={mapBounds}
              areas={result?.areas}
              points={result?.points}
              category={result?.category}
              customerPlaces={result?.business_profile?.customer_places}
              selected={area}
              nearby={nearbyView}
              onSelect={setSelected}
              onPhotos={openLocationPhotos}
              appearance={mapAppearance}
              onAppearanceChange={setMapAppearance}
            />
            {busy === "analysis" && (
              <div
                className="map-progress"
                role="progressbar"
                aria-label="Loading area evidence"
              />
            )}
          </div>
          {result && (
            <div className="legend" aria-label="Map legend">
              <span>
                <i className="legend-high" /> 80–100
              </span>
              <span>
                <i className="legend-good" /> 65–79
              </span>
              <span>
                <i className="legend-medium" /> 50–64
              </span>
              <span>
                <i className="legend-fair" /> 35–49
              </span>
              <span>
                <i className="legend-low" /> 0–34
              </span>
              <span>
                <i className="legend-unknown" /> Too little data
              </span>
              <span>
                <i className="legend-competitor dot" /> Competitor
              </span>
              <span>
                <i className="legend-poi dot" /> Potential customer location
              </span>
              <span>
                <i className="legend-transit dot" /> Public transit
              </span>
              <span>
                <i className="legend-cluster dot" /> Cluster
              </span>
            </div>
          )}
        </section>

        <section className="results panel" aria-labelledby="results-heading">
          <div className="panel-heading">
            <h2 id="results-heading" tabIndex={-1}>
              Areas to check
            </h2>
            {result && <span>{rankedCount} ranked</span>}
          </div>
          <p className="empty-result result-status" role="status">
            {resultMessage}
          </p>
          {busy === "analysis" && !result && (
            <div className="result-skeleton" aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          )}
          {!result && busy !== "analysis" && (
            <p className="empty-result">
              Fill in a business idea or choose a preset, then search for a
              place or find areas near you.
            </p>
          )}
          {result && (
            <div className="result-content">
              {result.partial_coverage &&
                result.ranking_limit !== "incomplete_coverage" && (
                  <p className="empty-result">{PARTIAL_COVERAGE_NOTE}</p>
                )}
              {!!displayCells?.length && (
                <ul className="area-list">
                  {displayCells?.map((cell) => (
                    <li key={cell.id}>
                      <button
                        type="button"
                        aria-pressed={selected === cell.id}
                        onClick={() => setSelected(cell.id)}
                      >
                        <MapPin aria-hidden="true" size={16} />
                        <span>
                          {cell.landmark ? (
                            <>
                              Near {cell.landmark}
                              <small>{cell.name}</small>
                            </>
                          ) : (
                            cell.name
                          )}
                          {cell.distance_m != null && (
                            <small>{distanceLabel(cell.distance_m)} away</small>
                          )}
                        </span>
                        <strong>{cell.suitability ?? "Unranked"}</strong>
                        <ChevronRight aria-hidden="true" size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!!result.source && result.areas.length > previewCells.length && (
                <button
                  type="button"
                  className="text-button show-cells"
                  onClick={() => setAllCells(!allCells)}
                >
                  {allCells
                    ? showUnrankedPreview
                      ? "Show fewer areas"
                      : "Show shortlist"
                    : "Show all map areas"}{" "}
                  <ArrowDown size={14} />
                </button>
              )}
              {area && (
                <Evidence
                  area={area}
                  points={pointIndex}
                  onPhotos={(opener) =>
                    openLocationPhotos(
                      {
                        label: area.landmark
                          ? "Near " + area.landmark
                          : area.name,
                        coordinates: area.center,
                      },
                      opener,
                    )
                  }
                  onSiteCheck={() => {
                    if (checkArea === area) visitHeading.current?.focus();
                    else setCheckFor(area);
                  }}
                />
              )}
            </div>
          )}
        </section>
      </div>

      {result?.analysis_id && (
        <EvidenceQuestions analysisId={result.analysis_id} area={area} />
      )}

      {result?.analysis_id && (
        <PropertyListings
          key={result.analysis_id}
          analysisId={result.analysis_id}
          center={result.location.center}
        />
      )}

      {result && checkArea && visitKey && (
        <section
          className="site-check-section"
          aria-labelledby="site-check-heading"
        >
          <header className="site-check-heading">
            <div>
              <h2 id="site-check-heading" ref={visitHeading} tabIndex={-1}>
                On-Site Check
              </h2>
              <p>{visitAreaLabel}</p>
            </div>
            <a href="#results-heading" className="text-button">
              Back to shortlist
            </a>
          </header>
          <SiteCheckMapRecords
            key={"map-records:" + visitKey}
            area={checkArea}
            points={pointIndex}
            source={result.source}
          />
          <OnSiteCheckForm
            key={visitKey}
            storageKey={visitKey}
            mapEvidence={{
              mapCriteria: visitMapCriteria(result),
              mapRank: checkArea.suitability === null ? "Unranked" : "Ranked",
              mapDataset: result.source?.dataset_timestamp ?? null,
              mapCounts: result.source
                ? {
                    anchors: checkArea.anchor_count,
                    competitors: checkArea.competitor_count,
                  }
                : null,
            }}
            areaLabel={visitAreaLabel}
          />
        </section>
      )}

      {result && canCompare && (
        <DecisionLab
          key={
            (result.location.id ?? result.location.center.join(",")) +
            ":" +
            result.nearby_radius_km +
            ":" +
            result.category +
            ":" +
            result.source?.dataset_timestamp
          }
          analysis={result}
          onSelect={setSelected}
          onReviewSource={revealSources}
        />
      )}

      <SavedOnSiteChecks records={savedChecks} />

      <details className="data-disclosure" id="evidence-source" ref={sources}>
        <summary>
          <span>
            <Database size={16} aria-hidden="true" /> Data sources
          </span>
          {result?.source && (
            <small>
              Dataset dated {evidenceDate(result.source.dataset_timestamp)}
            </small>
          )}
        </summary>
        <div className="data-disclosure-content">
          <p>
            Location search data from{" "}
            <a href="https://www.geonames.org/export/">GeoNames</a> and{" "}
            <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
          </p>
          {result?.source ? (
            <>
              <p>
                <a href={result.source.url} target="_blank" rel="noreferrer">
                  {result.source.name}
                </a>{" "}
                · {result.source.license} · {result.source.state}
                {result.source.provider_url && (
                  <>
                    {" "}
                    ·{" "}
                    <a
                      href={result.source.provider_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Data provider
                    </a>
                  </>
                )}
              </p>
              <p>
                {result.source.sample_size} places in this map-data sample.
                Retrieved {evidenceDate(result.source.retrieved_at)}. Scoring
                version {result.version}.
              </p>
              <p>
                {result.source.limitations} Individual observation dates are
                unavailable.
              </p>
            </>
          ) : (
            <p>Run an analysis to see its sources and dates.</p>
          )}
        </div>
      </details>
    </main>
  );

  return (
    <>
      {dashboard}
      {photoTarget && (
        <LocationPhotos target={photoTarget} onClose={closeLocationPhotos} />
      )}
      {reportOpen && completed && (
        <AnalysisReport
          analysis={completed.analysis}
          completedAt={completed.completedAt}
          selectedArea={area}
          siteVisit={reportVisit}
          shortlist={shortlist}
          rankedCount={rankedCount}
          points={pointIndex}
          onBack={() => {
            setReportOpen(false);
            requestAnimationFrame(() => reportButton.current?.focus());
          }}
        />
      )}
    </>
  );
}
