"use client";

import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
import { evidenceDate } from "@/lib/pilot";
import {
  parseVisit,
  readVisit,
  RENT_SOURCES,
  saveVisit,
  todayInIndia,
  VISIT_FIELDS,
  visitDate,
  visitsCsv,
  visitTimestamp,
  type SavedSiteVisit,
  type SiteVisit,
  type VisitEvidence,
} from "@/lib/on-site-check";

const number = new Intl.NumberFormat("en-IN");
const rent = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function VisitSummary({ visit }: { visit: SiteVisit }) {
  const { anchors, competitors, people, minutes, rent: quote } = visit.figures;
  const { mapCounts } = visit;
  return (
    <div className="visit-summary">
      <p>
        In-person observation ·{" "}
        <time dateTime={visitTimestamp(visit)}>{visitDate(visit)}</time>
      </p>
      {anchors !== undefined && (
        <p>Potential customer locations seen · {number.format(anchors)}</p>
      )}
      {competitors !== undefined && (
        <p>Similar businesses seen · {number.format(competitors)}</p>
      )}
      {people !== undefined && minutes !== undefined && (
        <p>
          Foot traffic observed · {number.format(people)} people in{" "}
          {number.format(minutes)} minutes
        </p>
      )}
      {quote !== undefined && visit.rentSource && (
        <p>
          Reported monthly asking rent · {rent.format(quote)} ·{" "}
          {RENT_SOURCES[visit.rentSource]}
        </p>
      )}
      {visit.notes && <p className="visit-notes">{visit.notes}</p>}
      {visit.mapDataset && (
        <p>
          Map dataset used for comparison ·{" "}
          <time dateTime={visit.mapDataset}>
            {evidenceDate(visit.mapDataset)}
          </time>
        </p>
      )}
      {mapCounts &&
        (mapCounts.anchors !== null || mapCounts.competitors !== null) && (
          <p>
            Saved map counts · Customer locations{" "}
            {mapCounts.anchors === null
              ? "Unknown"
              : number.format(mapCounts.anchors)}{" "}
            · Similar businesses{" "}
            {mapCounts.competitors === null
              ? "Unknown"
              : number.format(mapCounts.competitors)}
          </p>
        )}
    </div>
  );
}

export function SavedOnSiteChecks({ records }: { records: SavedSiteVisit[] }) {
  if (!records.length) return null;

  function download() {
    const url = URL.createObjectURL(
      new Blob([visitsCsv(records)], { type: "text/csv;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "bizspot-on-site-checks-" + todayInIndia() + ".csv";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <details className="panel saved-visits">
      <summary>Saved On-Site Checks</summary>
      <button
        type="button"
        className="text-button visit-export"
        onClick={download}
      >
        <Download size={16} aria-hidden="true" /> Download checks (CSV)
      </button>
      <ul>
        {records.map((record) => (
          <li key={record.key}>
            <details>
              <summary>
                {record.label} · {visitDate(record.visit)}
              </summary>
              <VisitSummary visit={record.visit} />
            </details>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function OnSiteCheckForm({
  storageKey,
  mapEvidence,
  areaLabel,
}: {
  storageKey: string;
  mapEvidence: VisitEvidence;
  areaLabel: string;
}) {
  const [saved, setSaved] = useState(() => readVisit(storageKey));
  const [startingNew, setStartingNew] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const today = todayInIndia();
  const draft = startingNew ? null : saved;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = parseVisit((field) => data.get(field), draft ?? mapEvidence);
    if ("error" in result) {
      setMessage({ text: result.error, error: true });
      return;
    }
    try {
      saveVisit(storageKey, result.visit, areaLabel);
      setSaved(result.visit);
      setStartingNew(false);
      setMessage({
        text: "Saved on this browser. The selected area’s report can include this check.",
        error: false,
      });
    } catch {
      setMessage({
        text: "This browser could not save the check. Your entries are still here.",
        error: true,
      });
    }
  }

  return (
    <>
      <form className="panel visit-form" onSubmit={save}>
        <p>
          Record what you saw in person. Your check stays in this browser and
          the map score stays based on map evidence.
        </p>
        {startingNew ? (
          <p className="filter-note">
            Saving a new check replaces the previous one for this area.
          </p>
        ) : saved && saved.mapDataset !== mapEvidence.mapDataset ? (
          <p className="filter-note">
            This saved check keeps its original map evidence.
          </p>
        ) : null}
        <div className="visit-inputs" key={startingNew ? "new" : "existing"}>
          <div className="visit-fields">
            <label>
              Visit date (IST)
              <input
                name="date"
                type="date"
                max={today}
                defaultValue={draft?.date ?? today}
                required
              />
            </label>
            <label>
              Visit time (IST)
              <input
                name="time"
                type="time"
                defaultValue={draft?.time}
                required
              />
            </label>
            {VISIT_FIELDS.map(({ key, label, example, min, max }) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  type="number"
                  min={min}
                  max={max}
                  step={1}
                  inputMode="numeric"
                  placeholder={"e.g. " + example}
                  defaultValue={draft?.figures[key]}
                />
              </label>
            ))}
            <label>
              Rent quote source
              <select name="rentSource" defaultValue={draft?.rentSource ?? ""}>
                <option value="">Choose a source</option>
                {Object.entries(RENT_SOURCES).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="filter-note">
            For foot traffic, enter the number of people and how many minutes
            you watched. For a rent quote, choose its source.
          </p>
          <label>
            Map differences or visit notes
            <textarea
              name="notes"
              rows={3}
              maxLength={800}
              placeholder="e.g. One mapped café had closed. The bus stop was easy to reach."
              defaultValue={draft?.notes}
            />
          </label>
        </div>
        <div className="visit-actions">
          <button className="button" type="submit">
            Save On-Site Check
          </button>
          {saved && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setStartingNew(!startingNew);
                setMessage(null);
              }}
            >
              {startingNew ? "Cancel new check" : "Start a new check"}
            </button>
          )}
          {message && (
            <p
              className={message.error ? "visit-error" : "filter-note"}
              role={message.error ? "alert" : "status"}
            >
              {message.text}
            </p>
          )}
        </div>
      </form>

      {saved && (
        <section
          className="panel visit-record"
          aria-label="Saved On-Site Check"
        >
          <h3>Saved check</h3>
          <VisitSummary visit={saved} />
        </section>
      )}
    </>
  );
}
