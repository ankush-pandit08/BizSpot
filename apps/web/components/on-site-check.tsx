"use client";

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
  visitTimestamp,
  type SiteVisit,
} from "@/lib/on-site-check";

const number = new Intl.NumberFormat("en-IN");
const rent = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function VisitSummary({ visit }: { visit: SiteVisit }) {
  const { anchors, competitors, people, minutes, rent: quote } = visit.figures;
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
    </div>
  );
}

export function OnSiteCheckForm({
  storageKey,
  mapDataset,
  areaLabel,
}: {
  storageKey: string;
  mapDataset: string | null;
  areaLabel: string;
}) {
  const [saved, setSaved] = useState(() => readVisit(storageKey));
  const [message, setMessage] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const today = todayInIndia();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = parseVisit((field) => data.get(field), mapDataset);
    if ("error" in result) {
      setMessage({ text: result.error, error: true });
      return;
    }
    try {
      saveVisit(storageKey, result.visit, areaLabel);
      setSaved(result.visit);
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
        <div className="visit-fields">
          <label>
            Visit date (IST)
            <input
              name="date"
              type="date"
              max={today}
              defaultValue={saved?.date ?? today}
              required
            />
          </label>
          <label>
            Visit time (IST)
            <input
              name="time"
              type="time"
              defaultValue={saved?.time}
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
                defaultValue={saved?.figures[key]}
              />
            </label>
          ))}
          <label>
            Rent quote source
            <select name="rentSource" defaultValue={saved?.rentSource ?? ""}>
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
          For foot traffic, enter the number of people and how many minutes you
          watched. For a rent quote, choose its source.
        </p>
        <label>
          Map differences or visit notes
          <textarea
            name="notes"
            rows={3}
            maxLength={800}
            placeholder="e.g. One mapped café had closed. The bus stop was easy to reach."
            defaultValue={saved?.notes}
          />
        </label>
        <div className="visit-actions">
          <button className="button" type="submit">
            Save On-Site Check
          </button>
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
