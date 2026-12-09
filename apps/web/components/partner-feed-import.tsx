"use client";

import { useEffect, useState, type FormEvent } from "react";
import { describeError, staffRequest, StaffError } from "@/lib/staff";

type Source = { source_key: string; source_name: string };
type Outcome = "created" | "revised" | "unchanged" | "older" | "conflict";
type ImportResult = {
  rows: { external_id: string; outcome: Outcome; message: string | null }[];
};
const outcomeLabels = {
  created: "Submitted for review",
  revised: "Updated and sent for review",
  unchanged: "Already imported",
  older: "Ignored older revision",
  conflict: "Skipped conflict",
} satisfies Record<Outcome, string>;

export function PartnerFeedImport({
  onImported,
  onSessionEnd,
}: {
  onImported: () => void;
  onSessionEnd: () => void;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="panel partner-import"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>Import partner listings</summary>
      {opened && (
        <ImportForm onImported={onImported} onSessionEnd={onSessionEnd} />
      )}
    </details>
  );
}

function ImportForm({
  onImported,
  onSessionEnd,
}: {
  onImported: () => void;
  onSessionEnd: () => void;
}) {
  const [sources, setSources] = useState<Source[] | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    staffRequest<Source[]>("property-sources", { signal: controller.signal })
      .then((items) => {
        if (!controller.signal.aborted) setSources(items);
      })
      .catch((issue) => {
        if (controller.signal.aborted) return;
        if (issue instanceof StaffError && issue.status === 401) onSessionEnd();
        else setSourceError(describeError(issue));
      });
    return () => controller.abort();
  }, [onSessionEnd]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("feed");
    setBusy(true);
    setError("");
    setResult(null);
    try {
      if (!(file instanceof File) || !file.size || file.size > 8192) {
        throw new Error("Choose a JSON file of up to 8 KB.");
      }
      let listings: unknown;
      try {
        listings = JSON.parse(await file.text());
      } catch {
        throw new Error("The file is not valid JSON.");
      }
      if (
        !Array.isArray(listings) ||
        listings.length < 1 ||
        listings.length > 10
      ) {
        throw new Error("Use a JSON array of 1 to 10 listings.");
      }
      const body = JSON.stringify({
        source_key: data.get("source_key"),
        listings,
      });
      if (new TextEncoder().encode(body).length > 8192) {
        throw new Error(
          "The batch exceeds 8 KB. Split it into smaller batches.",
        );
      }
      const report = await staffRequest<ImportResult>("property-feeds/import", {
        method: "POST",
        body,
      });
      setResult(report);
      if (
        report.rows.some(
          (row) => row.outcome === "created" || row.outcome === "revised",
        )
      )
        onImported();
      form.reset();
    } catch (issue) {
      if (issue instanceof StaffError && issue.status === 401) onSessionEnd();
      else setError(describeError(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="partner-import-body">
      {sourceError && (
        <p role="alert" className="property-error">
          {sourceError}
        </p>
      )}
      {!sources && !sourceError && (
        <p role="status">Loading authorized sources…</p>
      )}
      {sources?.length === 0 && (
        <p>Ask the local operator to register an authorized partner source.</p>
      )}
      {!!sources?.length && (
        <form className="staff-fields" onSubmit={submit}>
          <p className="filter-note">
            Upload a JSON batch from an authorized partner. Imported and updated
            units wait for staff review.
          </p>
          <label>
            <span id="partner-source-label">Partner source</span>
            <select
              name="source_key"
              aria-labelledby="partner-source-label"
              required
              defaultValue=""
            >
              <option value="">Choose a partner</option>
              {sources.map((source) => (
                <option key={source.source_key} value={source.source_key}>
                  {source.source_name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Partner batch file
            <input
              name="feed"
              type="file"
              accept=".json,application/json"
              required
              aria-describedby="partner-feed-limits"
            />
          </label>
          <p className="filter-note" id="partner-feed-limits">
            Use 1 to 10 listings per JSON batch, up to 8 KB.
          </p>
          <div>
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Importing…" : "Import for review"}
            </button>
          </div>
          {error && (
            <p role="alert" className="property-error">
              {error}
            </p>
          )}
        </form>
      )}
      {result && (
        <div role="status" className="partner-import-results">
          <p>Import results</p>
          <ul>
            {result.rows.map((row) => (
              <li key={row.external_id}>
                <strong>{row.external_id}</strong> ·{" "}
                {outcomeLabels[row.outcome]}
                {row.message && <p className="filter-note">{row.message}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
