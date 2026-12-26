"use client";

import {
  ArrowDown,
  ArrowRight,
  Camera,
  ChevronRight,
  ClipboardCheck,
  FileText,
  GripHorizontal,
  LocateFixed,
  MapPin,
  MapPinned,
  SlidersHorizontal,
  Sparkles,
  Store,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  apiPost,
  CATEGORIES,
  businessLabel,
  INDIA_BOUNDS,
  EMPTY_REQUIREMENTS,
  EXAMPLE,
  evidenceDate,
  isCategory,
  locationLabel,
  PARTIAL_COVERAGE_NOTE,
  PUNE_CAFE_DEMO_PATH,
  PUNE_CAFE_DEMO_PLACE,
  unrankedAnalysisMessage,
  type Analysis,
  type Area,
  type Category,
  type Location,
  type MapBounds,
  type Point,
  type Position,
  type Requirements,
} from "@/lib/pilot";
import {
  DEFAULT_RADIUS_KM,
  RADIUS_OPTIONS,
  distanceLabel,
  getDeviceLocation,
  isIndiaSearchCenter,
  nearbyMapBounds,
  type NearbyCenter,
  type NearbySearch,
} from "@/lib/nearby";
import { LocationSearch } from "./location-search";
import { AreaVisitActions } from "./area-visit-actions";
import { areaMarkers, type AreaMarker } from "@/lib/area-presentation";
import { NeighborhoodArt } from "./neighborhood-art";
import { PilotMap } from "./pilot-map";
import { LocationPhotos } from "./location-photos";
import type { PhotoTarget } from "@/lib/street-photos";
import { DecisionLab } from "./decision-lab";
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
const planExamples: Record<Category, string> = {
  cafe: EXAMPLE,
  pharmacy:
    "I want to open a pharmacy in Pune with a monthly rent budget of ₹30,000.",
  grocery:
    "I want to open a grocery store in Pune with an investment of ₹8 lakh.",
};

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
  marker,
  analysis,
  points,
  onSiteCheck,
  onPhotos,
  onShowMap,
}: {
  marker: AreaMarker;
  analysis: Analysis;
  points: Map<string, Point>;
  onSiteCheck: () => void;
  onPhotos: (opener: HTMLButtonElement) => void;
  onShowMap: () => void;
}) {
  const { area, title } = marker;
  return (
    <section className="area-evidence" aria-labelledby="area-heading">
      <header className="area-evidence-heading">
        <h3 id="area-heading">{title}</h3>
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
      <AreaVisitActions
        marker={marker}
        analysis={analysis}
        onShowMap={onShowMap}
      />
      <div className="area-explanation">
        <h4>
          {area.suitability === null
            ? "Why this area is unranked"
            : "Why this area ranked"}
        </h4>
        <p className="area-reason">{area.reason}</p>
      </div>
      <div className="evidence-overview">
        <dl>
          <div>
            <dt>
              <Store size={15} aria-hidden="true" /> Mapped similar businesses
            </dt>
            <dd>{area.competitor_count ?? "Unknown"}</dd>
          </div>
          <div>
            <dt>
              <UsersRound size={15} aria-hidden="true" /> Mapped potential
              customer places
            </dt>
            <dd>{area.anchor_count ?? "Unknown"}</dd>
          </div>
        </dl>
        <p>
          Map records may miss some places. Confirm activity and rent on site.
        </p>
      </div>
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
      <p className="area-map-reference">Map reference {area.id}</p>
    </section>
  );
}

const MIN_MAP_HEIGHT = 250;
const MAX_MAP_HEIGHT = 850;
const MAP_RESIZE_KEYS = {
  ArrowUp: -24,
  ArrowDown: 24,
  Home: -MAX_MAP_HEIGHT,
  End: MAX_MAP_HEIGHT,
};

export function Dashboard({
  initialCategory,
  puneCafeDemo,
}: {
  initialCategory: Category | null;
  puneCafeDemo: boolean;
}) {
  const prompt = useRef<HTMLTextAreaElement>(null);
  const preferences = useRef<HTMLDetailsElement>(null);
  const [requirements, setRequirements] = useState<Requirements>({
    ...EMPTY_REQUIREMENTS,
    category: initialCategory,
    city: puneCafeDemo ? PUNE_CAFE_DEMO_PLACE.name : null,
    location_id: puneCafeDemo ? PUNE_CAFE_DEMO_PLACE.id : null,
  });
  const [placeSelection, setPlaceSelection] = useState<{
    location: Location;
    source: "search" | "plan";
  } | null>(
    puneCafeDemo ? { location: PUNE_CAFE_DEMO_PLACE, source: "search" } : null,
  );
  const place = placeSelection?.location ?? null;
  const [nearbyCenter, setNearbyCenter] = useState<NearbyCenter | null>(null);
  const [radiusKm, setRadiusKm] = useState(DEFAULT_RADIUS_KM);
  const [unresolvedPlace, setUnresolvedPlace] = useState(false);
  const nearbyView = useMemo(
    () =>
      !place && !unresolvedPlace && nearbyCenter
        ? { ...nearbyCenter, radius_km: radiusKm }
        : undefined,
    [place, unresolvedPlace, nearbyCenter, radiusKm],
  );
  const nearbyLabel = nearbyView
    ? nearbyView.accuracy_m === undefined
      ? "Map pin"
      : "My location"
    : null;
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
  const [mapHeight, setMapHeight] = useState(420);
  const mapDrag = useRef<{ pointer: number; y: number; height: number } | null>(
    null,
  );
  function resizeMap(height: number) {
    setMapHeight(
      Math.max(MIN_MAP_HEIGHT, Math.min(MAX_MAP_HEIGHT, Math.round(height))),
    );
  }
  const [reportVisit, setReportVisit] = useState<SiteVisit | null>(null);
  const reportButton = useRef<HTMLButtonElement>(null);
  const result = completed?.analysis;
  const resultHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!result || !window.matchMedia("(max-width: 680px)").matches) return;
    const heading = resultHeading.current;
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [result]);
  const [selected, setSelected] = useState("");
  const mapPanel = useRef<HTMLElement>(null);
  const [mapFocus, setMapFocus] = useState<{ area: Area }>();

  function showAreaOnMap(area: Area) {
    setSelected(area.id);
    setMapFocus({ area });
    mapPanel.current?.focus({ preventScroll: true });
    mapPanel.current?.scrollIntoView({ block: "start" });
  }
  const [checkFor, setCheckFor] = useState<Area | null>(null);
  const savedChecks = useSyncExternalStore(
    subscribeToVisits,
    savedVisitsSnapshot,
    serverVisitsSnapshot,
  );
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
  const rankedAreas = useMemo(
    () => result?.areas.filter((cell) => cell.suitability !== null) ?? [],
    [result],
  );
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
        business_profile?: unknown;
        location: Location | null;
        unresolved_location?: boolean;
      }>("requirements", { text });
      if (
        !isCategory(parsed.requirements.category) ||
        parsed.business_profile
      ) {
        setRequirements((current) => ({ ...current, category: null }));
        setCompleted(null);
        setSelected("");
        setShowFilters(true);
        setError({
          scope: "plan",
          message:
            "BizSpot currently supports cafés, pharmacies, and grocery stores. Choose one of those categories to continue.",
        });
        return;
      }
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
      if (selection) setNearbyCenter(null);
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
        "Review your suggested search details below, then run your analysis.",
      );
      if (!selection && !unresolved && !nearbyView) {
        setBusy("plan-location");
        try {
          setNearbyCenter(await getDeviceLocation());
        } catch (err) {
          setNearbyCenter(null);
          setError({
            scope: "plan",
            message:
              err instanceof Error
                ? err.message
                : "We couldn’t find your location. Search for a place.",
          });
        }
      }
    } catch {
      setError({
        scope: "plan",
        message:
          "We couldn’t suggest search details. Try again or fill them in below.",
      });
    } finally {
      setBusy(null);
    }
  }

  function selectNearbyCenter(center: NearbyCenter) {
    setNearbyCenter(center);
    setPlaceSelection(null);
    setUnresolvedPlace(false);
    setRequirements((current) => ({
      ...current,
      city: null,
      location_id: null,
    }));
    setCompleted(null);
    setSelected("");
    setError(null);
  }

  function selectSearchPin([longitude, latitude]: Position) {
    if (busy !== null) return;
    setShowFilters(true);
    if (!isIndiaSearchCenter(latitude, longitude)) {
      setError({
        scope: "location",
        message: "Choose a point within India to start your search.",
      });
      return;
    }
    selectNearbyCenter({ latitude, longitude });
  }

  async function useDeviceLocation() {
    setError(null);
    setBusy("location");
    try {
      selectNearbyCenter(await getDeviceLocation());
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
    if (!isCategory(requirements.category) || (!place && unresolvedPlace)) {
      setError({
        scope: "analysis",
        message: "Confirm the place and review the business search criteria.",
      });
      return;
    }
    setBusy(place || nearbyView ? "analysis" : "analysis-location");
    setCheckFor(null);
    setCompleted(null);
    setSelected("");
    try {
      let request: Requirements & { nearby?: NearbySearch } = requirements;
      if (!place) {
        const center = nearbyView ?? (await getDeviceLocation());
        if (!nearbyView) setNearbyCenter(center);
        const nearby = { ...center, radius_km: radiusKm };
        request = { ...requirements, city: null, location_id: null, nearby };
      }
      setBusy("analysis");
      const response = await apiPost<Analysis>("analysis", request);
      const analysis =
        nearbyLabel === "Map pin"
          ? {
              ...response,
              city: nearbyLabel,
              location: { ...response.location, name: nearbyLabel },
            }
          : response;
      setCompleted({ analysis, completedAt: new Date().toISOString() });
      setSelected(
        analysis.areas.find((cell) => cell.suitability !== null)?.id ??
          (analysis.status === "limited" &&
          (analysis.source?.sample_size ?? 0) > 0
            ? analysis.areas[0]?.id
            : undefined) ??
          "",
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
      setError(null);
      setCompleted(null);
      setSelected("");
    }
  }

  const resultMessage = analysisResultMessage(result, rankedCount);
  const canCompare = Boolean(result?.source && result.areas.length >= 2);
  const showUnrankedPreview =
    result?.status === "limited" && (result.source?.sample_size ?? 0) > 0;
  const previewCells = useMemo(
    () => (showUnrankedPreview ? result.areas : rankedAreas).slice(0, 3),
    [rankedAreas, result, showUnrankedPreview],
  );
  const markerIndex = useMemo(
    () =>
      result
        ? areaMarkers(result.areas, result.location.center)
        : new Map<string, AreaMarker>(),
    [result],
  );
  const selectedMarker = markerIndex.get(selected);
  const extraMarker =
    area && !previewCells.includes(area) ? selectedMarker : undefined;
  const mapMarkers = useMemo(
    () => [
      ...previewCells.flatMap((cell) => markerIndex.get(cell.id) ?? []),
      ...(extraMarker ? [extraMarker] : []),
    ],
    [extraMarker, markerIndex, previewCells],
  );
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
      <section className="scouting-hero" aria-labelledby="scouting-title">
        <div className="scouting-copy">
          <h1 id="scouting-title">
            Find your next
            <br className="hero-heading-break" /> business location.
          </h1>
          <p>
            Compare locations across India for a café, pharmacy, or grocery
            store.
          </p>
        </div>
        <NeighborhoodArt />
      </section>
      <form
        id="business-plan"
        className="discovery-form"
        aria-labelledby="business-plan-title"
        onSubmit={extract}
      >
        <div className="discovery-intro">
          <span className="discovery-icon" aria-hidden="true">
            <Sparkles size={20} />
          </span>
          <h2 id="business-plan-title">Start with your business idea</h2>
          <p>
            Planning a café, pharmacy, or grocery store? Tell us what you have
            in mind and we’ll suggest search details you can review.
          </p>
          <details className="discovery-privacy">
            <summary>How we use your description</summary>
            <p>
              We may share it with a service that helps suggest search details.
            </p>
          </details>
        </div>
        <div className="discovery-editor">
          <label htmlFor="business-prompt">Describe your business</label>
          <textarea
            id="business-prompt"
            ref={prompt}
            maxLength={600}
            rows={3}
            aria-describedby="business-plan-help"
            placeholder="e.g. A pharmacy in Pune with a monthly rent budget of ₹30,000."
          />
          <p id="business-plan-help" className="filter-note">
            No place in mind? We can ask to use your current location.
          </p>
          <div className="discovery-actions">
            <button
              type="button"
              className="text-button"
              disabled={busy !== null}
              onClick={() => {
                if (prompt.current) {
                  prompt.current.value =
                    planExamples[requirements.category ?? "cafe"];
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
              {busy === "extract"
                ? "Preparing suggestions…"
                : "Suggest search details"}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="status form-feedback" role="status">
            {busy === "plan-location" ? "Finding your location…" : notice}
          </p>
          {error?.scope === "plan" && (
            <p className="status error" role="alert">
              {error.message}
            </p>
          )}
        </div>
      </form>
      <div className="dashboard-heading">
        <p className="scouting-place">
          <MapPin size={16} aria-hidden="true" />{" "}
          {result
            ? locationLabel(result.location)
            : place
              ? locationLabel(place)
              : nearbyView
                ? nearbyLabel + " · " + radiusKm + " km radius"
                : "India"}
        </p>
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
        </div>
      </div>
      <div className="workspace" data-results={Boolean(result) || undefined}>
        <aside
          className="filters panel"
          id="search-setup"
          aria-label="Analysis filters"
        >
          <div className="panel-heading">
            <h2>
              <SlidersHorizontal size={18} aria-hidden="true" /> Set up your
              search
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
              {puneCafeDemo &&
                !result &&
                place?.id === PUNE_CAFE_DEMO_PLACE.id &&
                requirements.category === "cafe" && (
                  <p className="status demo-ready">
                    Pune café demo is ready. Select Run analysis to see nearby
                    areas.
                  </p>
                )}
              <LocationSearch
                selected={place}
                nearbyLabel={nearbyLabel}
                onDeviceLocation={useDeviceLocation}
                onSelect={(location) => {
                  setPlaceSelection({ location, source: "search" });
                  setNearbyCenter(null);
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
              {nearbyView?.accuracy_m !== undefined && (
                <p className="filter-note location-accuracy">
                  Estimated accuracy ±{distanceLabel(nearbyView.accuracy_m)}. If
                  the blue dot looks wrong, choose a point on the map.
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
                  value={requirements.category ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    field("category", isCategory(value) ? value : null);
                  }}
                  required
                >
                  <option value="">Choose a category</option>
                  {Object.entries(CATEGORIES).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="scouting-budgets">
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
                    aria-describedby="rent-score-note"
                    placeholder="e.g. 30000"
                    inputMode="numeric"
                    value={requirements.monthly_rent_inr ?? ""}
                    onChange={(event) =>
                      field("monthly_rent_inr", numberValue(event.target.value))
                    }
                  />
                </label>
              </div>
              <p id="rent-score-note" className="filter-note rent-score-note">
                Use your budget for planning. Map scores exclude rent.
              </p>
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
            </fieldset>
            <button
              className="button analysis-submit"
              type="submit"
              aria-disabled={busy !== null || undefined}
              disabled={
                !isCategory(requirements.category) ||
                (!place && unresolvedPlace)
              }
            >
              {busy === "analysis"
                ? "Analyzing…"
                : place || nearbyLabel === "Map pin"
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
          ref={mapPanel}
          tabIndex={-1}
          style={
            { "--dashboard-map-height": `${mapHeight}px` } as CSSProperties
          }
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
                    ? nearbyLabel + " and search radius"
                    : "India location search"}
            </span>
          </div>
          {selectedMarker && (
            <div className="map-selected-area">
              <span
                className="area-pin-token"
                data-unranked={
                  selectedMarker.area.suitability === null || undefined
                }
              >
                {selectedMarker.pin}
              </span>
              <p aria-live="polite">{selectedMarker.title}</p>
            </div>
          )}
          <div className="map-region" id="area-map-region">
            <PilotMap
              bounds={mapBounds}
              areas={result?.areas}
              points={result?.points}
              category={result?.category}
              customerPlaces={result?.business_profile?.customer_places}
              selected={area}
              markers={mapMarkers}
              focusTarget={
                mapFocus && result?.areas.includes(mapFocus.area)
                  ? mapFocus
                  : undefined
              }
              nearby={nearbyView}
              onSelect={setSelected}
              onPhotos={openLocationPhotos}
              onSearchPin={busy === null ? selectSearchPin : undefined}
            />
            {busy === "analysis" && (
              <div
                className="map-progress"
                role="progressbar"
                aria-label="Loading area evidence"
              />
            )}
          </div>
          <div
            className="map-resize-handle"
            role="separator"
            tabIndex={0}
            aria-label="Resize map"
            aria-controls="area-map-region"
            aria-orientation="horizontal"
            aria-valuemin={MIN_MAP_HEIGHT}
            aria-valuemax={MAX_MAP_HEIGHT}
            aria-valuenow={mapHeight}
            aria-valuetext={`${mapHeight} pixels high`}
            onPointerDown={(event) => {
              if (event.button !== 0 || !event.isPrimary) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              mapDrag.current = {
                pointer: event.pointerId,
                y: event.clientY,
                height: mapHeight,
              };
            }}
            onPointerMove={(event) => {
              const drag = mapDrag.current;
              if (drag?.pointer === event.pointerId) {
                resizeMap(drag.height + event.clientY - drag.y);
              }
            }}
            onLostPointerCapture={() => {
              mapDrag.current = null;
            }}
            onKeyDown={(event) => {
              if (!Object.hasOwn(MAP_RESIZE_KEYS, event.key)) return;
              event.preventDefault();
              resizeMap(
                mapHeight +
                  MAP_RESIZE_KEYS[event.key as keyof typeof MAP_RESIZE_KEYS],
              );
            }}
          >
            <GripHorizontal size={18} aria-hidden="true" />
            Drag to resize
          </div>
          {selectedMarker && (
            <a
              href="#shortlist-heading"
              className="text-button map-shortlist-link"
            >
              Go to shortlist <ArrowDown size={14} aria-hidden="true" />
            </a>
          )}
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

        {result && (
          <header className="analysis-summary">
            <div>
              <h2 id="results-heading" ref={resultHeading} tabIndex={-1}>
                Areas to check
              </h2>
              <p>
                {locationLabel(result.location)} · {businessLabel(result)}
              </p>
            </div>
            <span>{rankedCount} ranked</span>
          </header>
        )}
        <section className="results panel" aria-labelledby="results-heading">
          {!result && (
            <div className="panel-heading">
              <h2 id="results-heading" tabIndex={-1}>
                <MapPinned size={19} aria-hidden="true" /> Areas to check
              </h2>
            </div>
          )}
          {result?.source && (
            <p className="empty-result results-source-date">
              <a href={result.source.url} target="_blank" rel="noreferrer">
                {result.source.name}
              </a>
              {" · Dataset dated "}
              {evidenceDate(result.source.dataset_timestamp)}
              {result.source.state === "snapshot" ? " · Saved snapshot" : ""}
            </p>
          )}
          <p
            className={
              result?.status === "complete"
                ? "sr-only"
                : "empty-result result-status"
            }
            role="status"
          >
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
            <div className="scouting-empty">
              <MapPinned size={32} aria-hidden="true" />
              <strong>Run an analysis to see areas to check.</strong>
              <p className="empty-result">
                Choose a location and business category to explore the local
                evidence.
              </p>
            </div>
          )}
          {result && (
            <div className="result-content">
              {rankedCount === 0 && !puneCafeDemo && (
                <Link
                  href={PUNE_CAFE_DEMO_PATH}
                  className="text-button results-demo-link"
                >
                  Try Pune café demo <ArrowRight size={15} aria-hidden="true" />
                </Link>
              )}
              {result.partial_coverage &&
                result.ranking_limit !== "incomplete_coverage" && (
                  <p className="empty-result">{PARTIAL_COVERAGE_NOTE}</p>
                )}
              {!!displayCells?.length && (
                <>
                  <div className="analysis-shortlist-heading">
                    <h3 id="shortlist-heading" tabIndex={-1}>
                      {rankedCount > 0 ? "Shortlist" : "Areas to review"}
                    </h3>
                    {area && (
                      <button
                        type="button"
                        className="text-button shortlist-show-map"
                        onClick={() => showAreaOnMap(area)}
                      >
                        <MapPin size={15} aria-hidden="true" /> Show on map
                      </button>
                    )}
                    <p>
                      {rankedCount > 0
                        ? "Map scores exclude rent. When scores tie, areas with more evidence come first."
                        : "Pins marked U show unranked areas you can still inspect."}
                    </p>
                  </div>
                  <ul className="area-list analysis-area-list">
                    {displayCells?.map((cell) => {
                      const marker = markerIndex.get(cell.id);
                      if (!marker) return null;
                      return (
                        <li key={cell.id}>
                          <button
                            type="button"
                            data-testid={"result-area-" + cell.id}
                            aria-pressed={selected === cell.id}
                            onClick={() => setSelected(cell.id)}
                          >
                            <span
                              className="area-pin-token"
                              data-unranked={
                                cell.suitability === null || undefined
                              }
                              aria-label={"Map pin " + marker.pin}
                            >
                              {marker.pin}
                            </span>
                            <span className="analysis-area-title">
                              {marker.title}
                              {cell.anchor_count != null &&
                                cell.competitor_count != null && (
                                  <small>
                                    {cell.anchor_count} customer{" "}
                                    {cell.anchor_count === 1
                                      ? "place"
                                      : "places"}{" "}
                                    · {cell.competitor_count} similar{" "}
                                    {cell.competitor_count === 1
                                      ? "business"
                                      : "businesses"}
                                  </small>
                                )}
                              {cell.distance_m != null && (
                                <small>
                                  {distanceLabel(cell.distance_m)} away
                                </small>
                              )}
                            </span>
                            <strong className="analysis-area-score">
                              {cell.suitability === null ? (
                                "Unranked"
                              ) : (
                                <>
                                  {cell.suitability}
                                  <small>out of 100</small>
                                </>
                              )}
                            </strong>
                            <ChevronRight aria-hidden="true" size={15} />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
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
              {area && selectedMarker && (
                <Evidence
                  key={area.id}
                  marker={selectedMarker}
                  analysis={result}
                  points={pointIndex}
                  onShowMap={() => showAreaOnMap(area)}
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
          markers={markerIndex}
          onSelect={showAreaOnMap}
        />
      )}

      <SavedOnSiteChecks records={savedChecks} />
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
          shortlist={rankedAreas.slice(0, 6)}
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
