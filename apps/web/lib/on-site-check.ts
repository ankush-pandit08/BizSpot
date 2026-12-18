import {
  CUSTOMER_PLACES,
  PRESET_CUSTOMER_PLACES,
  evidenceDate,
  type Analysis,
  type Area,
  type BusinessProfile,
} from "./pilot";

export const VISIT_FIELDS = [
  {
    key: "anchors",
    label: "Potential customer locations seen",
    example: "3",
    min: 0,
    max: 10000,
  },
  {
    key: "competitors",
    label: "Similar businesses seen",
    example: "2",
    min: 0,
    max: 10000,
  },
  {
    key: "people",
    label: "People who passed",
    example: "32",
    min: 0,
    max: 10000,
  },
  {
    key: "minutes",
    label: "Minutes watched",
    example: "15",
    min: 1,
    max: 1440,
  },
  {
    key: "rent",
    label: "Monthly asking rent (₹)",
    example: "30000",
    min: 1,
    max: 10000000,
  },
] as const;

export const RENT_SOURCES = {
  direct: "Owner or agent",
  sign: "Property sign",
  listing: "Property listing",
  other: "Other local source",
} as const;

export const COUNT_COVERAGE = {
  full: "Full 600 m area",
  partial: "Part of the 600 m area",
} as const;

type CountCoverage = keyof typeof COUNT_COVERAGE;
type CountKind = "anchors" | "competitors";

type VisitNumbers = Partial<
  Record<(typeof VISIT_FIELDS)[number]["key"], number>
>;
type RentSource = keyof typeof RENT_SOURCES;
type MapCriteria = {
  customerPlaces: string;
  competitorTags: string | null;
};

export type VisitEvidence = {
  mapDataset: string | null;
  mapCounts: Record<CountKind, number | null> | null;
  mapRank: "Ranked" | "Unranked" | null;
  mapCriteria: MapCriteria | null;
};

export type SiteVisit = VisitEvidence & {
  date: string;
  time: string;
  countCoverage: CountCoverage | null;
  figures: VisitNumbers;
  rentSource: RentSource | null;
  notes: string;
};

const storagePrefix = "bizspot-on-site-v1:";

export type SavedSiteVisit = { key: string; label: string; visit: SiteVisit };

const dateInIndia = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function todayInIndia() {
  return dateInIndia.format(new Date());
}

function competitorTags(profile: BusinessProfile) {
  return [
    ...new Set(
      profile.competitor_tags.map(({ key, value }) => key + "=" + value),
    ),
  ].sort();
}

export function checkKey(analysis: Analysis, area: Area) {
  const location = analysis.location.id ?? "nearby";
  const profile = analysis.business_profile;
  if (profile) {
    return (
      storagePrefix +
      "custom:" +
      JSON.stringify([
        location,
        area.id,
        area.center,
        profile.name,
        competitorTags(profile),
        [...new Set(profile.customer_places)].sort(),
      ])
    );
  }

  return (
    storagePrefix +
    [location, analysis.category, area.id, ...area.center].join(":")
  );
}

export function visitMapCriteria(analysis: Analysis): MapCriteria | null {
  const profile = analysis.business_profile;
  const places = profile
    ? [...new Set(profile.customer_places)].sort()
    : analysis.category === "custom"
      ? []
      : PRESET_CUSTOMER_PLACES[analysis.category];
  if (places.length === 0) return null;

  return {
    customerPlaces: places.map((place) => CUSTOMER_PLACES[place]).join(", "),
    competitorTags: profile ? competitorTags(profile).join(", ") : null,
  };
}

export function visitTimestamp({ date, time }: SiteVisit) {
  return date + "T" + time + ":00+05:30";
}

export function visitDate(visit: SiteVisit) {
  return evidenceDate(visitTimestamp(visit));
}

export function parseVisit(
  field: (name: string) => unknown,
  evidence: VisitEvidence,
): { visit: SiteVisit } | { error: string } {
  const date = field("date");
  const time = field("time");
  const dateString = typeof date === "string" ? date : "";
  const parsedDate = new Date(dateString + "T00:00:00Z");
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateString) ||
    !Number.isFinite(parsedDate.valueOf()) ||
    parsedDate.toISOString().slice(0, 10) !== dateString ||
    dateString > todayInIndia()
  )
    return { error: "Enter the date of your visit in India." };
  if (typeof time !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { error: "Enter the time of your visit in India." };
  }

  const figures: VisitNumbers = {};
  for (const { key, label, min, max } of VISIT_FIELDS) {
    const value = field(key);
    if (value == null || value === "") continue;
    const number =
      typeof value === "string" || typeof value === "number"
        ? Number(value)
        : NaN;
    if (
      (typeof value !== "string" && typeof value !== "number") ||
      !/^\d+$/.test(String(value)) ||
      !Number.isInteger(number) ||
      number < min ||
      number > max
    )
      return {
        error:
          label + " must be a whole number from " + min + " to " + max + ".",
      };
    figures[key] = number;
  }
  if ((figures.people === undefined) !== (figures.minutes === undefined)) {
    return {
      error: "Enter both the number of people and the minutes you watched.",
    };
  }

  const source = field("rentSource");
  const rentSource =
    typeof source === "string" && Object.hasOwn(RENT_SOURCES, source)
      ? (source as RentSource)
      : null;
  if (figures.rent !== undefined && !rentSource) {
    return { error: "Choose where the rent quote came from." };
  }
  const rawNotes = field("notes");
  const notes = typeof rawNotes === "string" ? rawNotes.trim() : "";
  if (notes.length > 800)
    return { error: "Keep your notes within 800 characters." };
  if (!notes && !Object.keys(figures).length) {
    return { error: "Add at least one observation before saving." };
  }

  const coverage = field("countCoverage");
  const countCoverage =
    coverage === "full" || coverage === "partial" ? coverage : null;

  return {
    visit: {
      mapDataset: evidence.mapDataset,
      mapCounts: evidence.mapCounts,
      mapRank: evidence.mapRank,
      mapCriteria: evidence.mapCriteria,
      date: dateString,
      time,
      countCoverage,
      figures,
      rentSource: figures.rent === undefined ? null : rentSource,
      notes,
    },
  };
}

export function countDifference(visit: SiteVisit, kind: CountKind) {
  const mapped = visit.mapCounts?.[kind];
  const seen = visit.figures[kind];
  if (visit.countCoverage !== "full" || mapped == null || seen === undefined) {
    return null;
  }
  return seen - mapped;
}

function validMapCount(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === "number" && Number.isSafeInteger(value) && value >= 0)
  );
}

function readSavedVisit(key: string): SavedSiteVisit | null {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return null;
    const data = JSON.parse(stored);
    if (
      !data ||
      typeof data !== "object" ||
      !data.figures ||
      typeof data.figures !== "object"
    )
      return null;
    const fields = {
      ...data.figures,
      date: data.date,
      time: data.time,
      countCoverage: data.countCoverage,
      rentSource: data.rentSource,
      notes: data.notes,
    };
    const dataset =
      typeof data.mapDataset === "string" &&
      Number.isFinite(Date.parse(data.mapDataset))
        ? data.mapDataset
        : null;
    const counts = data.mapCounts;
    const mapCounts =
      dataset &&
      counts &&
      validMapCount(counts.anchors) &&
      validMapCount(counts.competitors)
        ? { anchors: counts.anchors, competitors: counts.competitors }
        : null;
    const criteria = data.mapCriteria;
    const result = parseVisit((name) => fields[name], {
      mapCriteria:
        typeof criteria?.customerPlaces === "string" && criteria.customerPlaces
          ? {
              customerPlaces: criteria.customerPlaces,
              competitorTags:
                typeof criteria.competitorTags === "string"
                  ? criteria.competitorTags
                  : null,
            }
          : null,
      mapDataset: dataset,
      mapCounts,
      mapRank:
        data.mapRank === "Ranked" || data.mapRank === "Unranked"
          ? data.mapRank
          : null,
    });
    if ("error" in result) return null;
    return {
      key,
      label:
        typeof data.label === "string" && data.label.trim()
          ? data.label
          : "Saved area",
      visit: result.visit,
    };
  } catch {
    return null;
  }
}

export function readVisit(key: string) {
  return readSavedVisit(key)?.visit ?? null;
}

const csvHeaders = [
  "Area",
  "Visit time (IST)",
  "Map dataset timestamp",
  "Mapped customer locations",
  "Observed customer locations",
  "Mapped similar businesses",
  "Observed similar businesses",
  "People counted",
  "Minutes watched",
  "Monthly asking rent (INR)",
  "Rent quote source",
  "Visit notes",
  "Original map ranking",
  "On-site count coverage",
  "Customer locations difference (observed minus mapped)",
  "Similar businesses difference (observed minus mapped)",
  "Customer location types counted",
  "Similar business map tags",
];

function csvCell(value: string | number | null | undefined) {
  if (value == null) return "";
  if (typeof value === "number") return String(value);
  // Keep formula-like text readable even if a spreadsheet strips CSV quoting.
  const text = /^[\t\r\n]|^\s*[-=+@＝＋－＠]/u.test(value)
    ? "Text: " + value
    : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function visitsCsv(records: SavedSiteVisit[]) {
  const rows = records.map(({ label, visit }) => [
    label,
    visitTimestamp(visit),
    visit.mapDataset,
    visit.mapCounts?.anchors,
    visit.figures.anchors,
    visit.mapCounts?.competitors,
    visit.figures.competitors,
    visit.figures.people,
    visit.figures.minutes,
    visit.figures.rent,
    visit.rentSource ? RENT_SOURCES[visit.rentSource] : null,
    visit.notes,
    visit.mapRank,
    visit.countCoverage ? COUNT_COVERAGE[visit.countCoverage] : null,
    countDifference(visit, "anchors"),
    countDifference(visit, "competitors"),
    visit.mapCriteria?.customerPlaces,
    visit.mapCriteria?.competitorTags,
  ]);
  return (
    "\uFEFF" +
    [csvHeaders, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n") +
    "\r\n"
  );
}

function listVisits() {
  const saved: SavedSiteVisit[] = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(storagePrefix)) continue;
      const record = readSavedVisit(key);
      if (record) saved.push(record);
    }
  } catch {
    return [];
  }
  return saved.sort((left, right) =>
    visitTimestamp(right.visit).localeCompare(visitTimestamp(left.visit)),
  );
}

export function saveVisit(key: string, visit: SiteVisit, label: string) {
  localStorage.setItem(key, JSON.stringify({ ...visit, label }));
  window.dispatchEvent(new Event(visitEvent));
}

const visitEvent = "bizspot:saved-visits";
const emptyVisits: SavedSiteVisit[] = [];
let visitSnapshot: SavedSiteVisit[] | undefined;

export function savedVisitsSnapshot() {
  return (visitSnapshot ??= listVisits());
}

export function serverVisitsSnapshot() {
  return emptyVisits;
}

export function subscribeToVisits(listener: () => void) {
  function refresh() {
    visitSnapshot = undefined;
    listener();
  }
  window.addEventListener("storage", refresh);
  window.addEventListener(visitEvent, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(visitEvent, refresh);
    visitSnapshot = undefined;
  };
}
