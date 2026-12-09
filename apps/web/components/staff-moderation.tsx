"use client";

import { ClipboardCheck, ExternalLink, LogOut, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { evidenceDate } from "@/lib/pilot";
import { fieldCheckDate, fieldCheckMethods } from "@/lib/property-feed";
import { describeError, staffRequest, StaffError } from "@/lib/staff";
import { todayInIndia } from "@/lib/on-site-check";
import { PartnerFeedImport } from "./partner-feed-import";

type Session = { enabled: boolean; username: string | null };
type Status = "pending" | "verified" | "rejected" | "withdrawn";
type Availability = "available" | "coming_soon" | "unavailable";
type Action = "verify" | "reject" | "withdraw";
type QueueEntry = {
  id: string;
  address: string;
  postal_code: string;
  availability: Availability;
  submitted_at: string;
  reviewed_at: string | null;
};
type Details = {
  listing: QueueEntry & {
    latitude: number;
    longitude: number;
    monthly_rent_inr: number;
    deposit_inr: number | null;
    size_sqft: number;
    source_url: string;
    photo_url: string | null;
    verification_note: string | null;
    contact: string | null;
    share_contact: boolean;
    status: Status;
  };
  feed?: {
    source_name: string;
    attribution_url: string;
    external_id: string;
    source_updated_at: string;
    enabled: boolean;
  } | null;
  reviews: {
    reviewer: string | null;
    action: Action;
    note: string;
    reviewed_at: string;
    checked_on?: string | null;
    method?: keyof typeof fieldCheckMethods | null;
    checked_rent_inr?: number | null;
    checked_availability?: Availability | null;
  }[];
};

const statuses = {
  pending: "Pending",
  verified: "Verified",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
} satisfies Record<Status, string>;
const availability = {
  available: "Available",
  coming_soon: "Coming soon",
  unavailable: "Unavailable",
} satisfies Record<Availability, string>;
const actions = {
  verify: "Verify",
  reject: "Reject",
  withdraw: "Withdraw",
} satisfies Record<Action, string>;
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("en-IN");

export function StaffModeration() {
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    staffRequest<Session>("session", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setSession(data);
      })
      .catch((issue) => {
        if (!controller.signal.aborted) setError(describeError(issue));
      });
    return () => controller.abort();
  }, [attempt]);

  const signedOut = useCallback(() => {
    setSession({ enabled: true, username: null });
    setError("Your staff session ended. Sign in again.");
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError("");
    try {
      const result = await staffRequest<Session>("session", {
        method: "POST",
        body: JSON.stringify({
          username: values.get("username"),
          password: values.get("password"),
        }),
      });
      form.reset();
      setSession(result);
    } catch (issue) {
      setError(describeError(issue));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setSession(await staffRequest<Session>("session", { method: "DELETE" }));
    } catch (issue) {
      setError(describeError(issue));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main id="main" className="dashboard staff-page">
      <div className="staff-header">
        <div>
          <h1>
            <ClipboardCheck aria-hidden="true" size={25} /> Property review
          </h1>
          {session?.username && <p>Signed in as {session.username}</p>}
        </div>
        {session?.username && (
          <button
            type="button"
            className="text-button"
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut aria-hidden="true" size={16} /> Sign out
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="status error">
          {error}
        </p>
      )}
      {!session &&
        (error ? (
          <button
            type="button"
            className="button"
            onClick={() => {
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        ) : (
          <p role="status">Checking staff access…</p>
        ))}
      {session && !session.username && (
        <div className="panel staff-login">
          {session.enabled ? (
            <form className="staff-fields" onSubmit={login}>
              <label>
                Staff username
                <input
                  name="username"
                  autoComplete="username"
                  required
                  maxLength={48}
                />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  maxLength={128}
                />
              </label>
              <div>
                <button className="button" type="submit" disabled={busy}>
                  {busy ? "Signing in…" : "Sign in"}
                </button>
              </div>
            </form>
          ) : (
            <p>
              Staff access has not been set up. Ask the local operator to create
              a staff account.
            </p>
          )}
        </div>
      )}
      {session?.username && (
        <ModerationQueue key={session.username} onSessionEnd={signedOut} />
      )}
    </main>
  );
}

function ModerationQueue({ onSessionEnd }: { onSessionEnd: () => void }) {
  const [status, setStatus] = useState<Status>("pending");
  const [queue, setQueue] = useState<QueueEntry[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [queueError, setQueueError] = useState("");
  const [detailError, setDetailError] = useState("");
  const [notice, setNotice] = useState("");
  const [queueRefresh, setQueueRefresh] = useState(0);
  const [detailRefresh, setDetailRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    staffRequest<QueueEntry[]>("properties?status=" + status, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setQueue(data);
      })
      .catch((issue) => {
        if (controller.signal.aborted) return;
        if (issue instanceof StaffError && issue.status === 401) onSessionEnd();
        else setQueueError(describeError(issue));
      });
    return () => controller.abort();
  }, [status, queueRefresh, onSessionEnd]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    staffRequest<Details>("properties/" + selected, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) setDetails(data);
      })
      .catch((issue) => {
        if (controller.signal.aborted) return;
        if (issue instanceof StaffError && issue.status === 401) onSessionEnd();
        else setDetailError(describeError(issue));
      });
    return () => controller.abort();
  }, [selected, detailRefresh, onSessionEnd]);

  function openProperty(id: string | null) {
    setSelected(id);
    setDetails(null);
    setDetailError("");
    setNotice("");
    setDetailRefresh((value) => value + 1);
  }

  function refreshQueue() {
    setQueue(null);
    setQueueError("");
    setQueueRefresh((value) => value + 1);
  }

  return (
    <>
      <PartnerFeedImport
        onSessionEnd={onSessionEnd}
        onImported={() => {
          openProperty(null);
          refreshQueue();
        }}
      />
      <div className="staff-workspace">
        <section
          className="panel staff-panel"
          aria-labelledby="review-queue-heading"
        >
          <div className="staff-row">
            <h2 id="review-queue-heading">Review queue</h2>
            <button
              type="button"
              className="text-button"
              onClick={refreshQueue}
            >
              <RefreshCw aria-hidden="true" size={15} /> Refresh queue
            </button>
          </div>
          <label>
            Show submissions
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as Status);
                openProperty(null);
                refreshQueue();
              }}
            >
              {(Object.keys(statuses) as Status[]).map((key) => (
                <option key={key} value={key}>
                  {statuses[key]}
                </option>
              ))}
            </select>
          </label>
          {queueError && (
            <p role="alert" className="property-error">
              {queueError}
            </p>
          )}
          {!queue && !queueError && <p role="status">Loading the queue…</p>}
          {queue && queue.length === 0 && (
            <p>No {statuses[status].toLowerCase()} submissions.</p>
          )}
          {queue && queue.length > 0 && (
            <ul className="staff-queue">
              {queue.map((listing) => (
                <li key={listing.id}>
                  <button
                    type="button"
                    aria-pressed={listing.id === selected}
                    onClick={() => openProperty(listing.id)}
                  >
                    <strong>{listing.address}</strong>
                    <small>
                      {listing.postal_code} ·{" "}
                      {availability[listing.availability]}
                    </small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          className="panel staff-panel"
          aria-labelledby="review-details-heading"
        >
          <h2 id="review-details-heading">Submission details</h2>
          {!selected && <p>Select a submission to inspect its evidence.</p>}
          {selected && !details && !detailError && (
            <p role="status">Loading submission…</p>
          )}
          {detailError && (
            <p role="alert" className="property-error">
              {detailError}
            </p>
          )}
          {notice && (
            <p role="status" className="staff-notice">
              {notice}
            </p>
          )}
          {details && (
            <PropertyReview
              key={
                details.listing.id + ":" + (details.listing.reviewed_at ?? "")
              }
              details={details}
              onSessionEnd={onSessionEnd}
              onReload={() => openProperty(details.listing.id)}
              onSaved={(updated) => {
                setDetails((current) =>
                  current?.listing.id === updated.listing.id
                    ? updated
                    : current,
                );
                setNotice(
                  "Review saved for " +
                    updated.listing.address +
                    ". " +
                    statuses[updated.listing.status] +
                    ".",
                );
                refreshQueue();
              }}
            />
          )}
        </section>
      </div>
    </>
  );
}

function PropertyReview({
  details,
  onSessionEnd,
  onReload,
  onSaved,
}: {
  details: Details;
  onSessionEnd: () => void;
  onReload: () => void;
  onSaved: (details: Details) => void;
}) {
  const { listing, reviews, feed } = details;
  const canVerify = !feed || feed.enabled;
  const allowed: Action[] =
    listing.status === "pending"
      ? canVerify
        ? ["verify", "reject"]
        : ["reject"]
      : listing.status === "verified"
        ? canVerify
          ? ["verify", "withdraw"]
          : ["withdraw"]
        : [];
  const [action, setAction] = useState<Action>(allowed[0] ?? "verify");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StaffError | null>(null);
  const needsCheck = Boolean(feed && action === "verify");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      onSaved(
        await staffRequest<Details>("properties/" + listing.id + "/review", {
          method: "POST",
          body: JSON.stringify({
            action,
            note: values.get("note"),
            availability: values.get("availability"),
            expected_status: listing.status,
            expected_reviewed_at: listing.reviewed_at,
            ...(needsCheck
              ? {
                  field_check: {
                    checked_on: values.get("checked_on"),
                    method: values.get("method"),
                    asking_rent_inr: Number(values.get("checked_rent")),
                  },
                }
              : {}),
          }),
        }),
      );
    } catch (issue) {
      if (issue instanceof StaffError && issue.status === 401) onSessionEnd();
      else
        setError(
          issue instanceof StaffError
            ? issue
            : new StaffError(0, describeError(issue)),
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="staff-row">
        <h3>
          {listing.address}, {listing.postal_code}
        </h3>
        <span className="staff-status">{statuses[listing.status]}</span>
      </div>
      <p>
        {money.format(listing.monthly_rent_inr)} monthly asking rent ·{" "}
        {number.format(listing.size_sqft)} sq ft
        {listing.deposit_inr !== null &&
          " · " + money.format(listing.deposit_inr) + " deposit"}
      </p>
      <p>
        {availability[listing.availability]} · Submitted{" "}
        {evidenceDate(listing.submitted_at)}
      </p>
      {feed && (
        <p className="filter-note">
          Partner{" "}
          <a href={feed.attribution_url} target="_blank" rel="noreferrer">
            {feed.source_name}
          </a>
          {" · "}
          {feed.external_id} · Reported {evidenceDate(feed.source_updated_at)}
          {!feed.enabled && " · Source disabled"}
        </p>
      )}
      <div className="property-links">
        <a href={listing.source_url} target="_blank" rel="noreferrer">
          Listing evidence <ExternalLink aria-hidden="true" size={13} />
        </a>
        {listing.photo_url && (
          <a href={listing.photo_url} target="_blank" rel="noreferrer">
            Property photo <ExternalLink aria-hidden="true" size={13} />
          </a>
        )}
        <a
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(listing.latitude + "," + listing.longitude)
          }
          target="_blank"
          rel="noreferrer"
        >
          View map pin <ExternalLink aria-hidden="true" size={13} />
        </a>
      </div>
      {listing.contact && listing.share_contact && (
        <p>Business contact · {listing.contact}</p>
      )}
      {listing.verification_note && (
        <p className="staff-note">
          <strong>Submitter’s note</strong>
          <br />
          {listing.verification_note}
        </p>
      )}
      {allowed.length > 0 && (
        <form className="staff-fields staff-decision" onSubmit={save}>
          <h4>Record a decision</h4>
          <p className="filter-note">
            Check the unit, availability, asking rent, and permission to publish
            before verifying.
          </p>
          <label>
            <span id="staff-action-label">Decision</span>
            <select
              aria-labelledby="staff-action-label"
              value={action}
              onChange={(event) => setAction(event.target.value as Action)}
            >
              {allowed.map((value) => (
                <option key={value} value={value}>
                  {actions[value]}
                </option>
              ))}
            </select>
          </label>
          {action === "verify" && (
            <label>
              <span id="staff-availability-label">Confirmed availability</span>
              <select
                name="availability"
                defaultValue={needsCheck ? "" : listing.availability}
                required
                aria-labelledby="staff-availability-label"
              >
                {needsCheck && (
                  <option value="">Choose confirmed availability</option>
                )}
                {(Object.keys(availability) as Availability[]).map((value) => (
                  <option key={value} value={value}>
                    {availability[value]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {needsCheck && (
            <>
              <label>
                Field check date
                <input
                  type="date"
                  name="checked_on"
                  max={todayInIndia()}
                  required
                />
              </label>
              <label>
                <span id="field-check-method-label">Field check method</span>
                <select
                  name="method"
                  aria-labelledby="field-check-method-label"
                  defaultValue=""
                  required
                >
                  <option value="">Choose a method</option>
                  {Object.entries(fieldCheckMethods).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Confirmed asking rent (₹)
                <input
                  type="number"
                  name="checked_rent"
                  min={1}
                  max={10000000}
                  placeholder={String(listing.monthly_rent_inr)}
                  required
                />
              </label>
            </>
          )}
          <label>
            Review note
            <textarea
              name="note"
              rows={3}
              required
              minLength={5}
              maxLength={500}
              placeholder="Record what you checked and why you made this decision."
            />
          </label>
          <div>
            <button type="submit" className="button" disabled={busy}>
              {busy ? "Saving…" : "Save decision"}
            </button>
          </div>
          {error && (
            <p role="alert" className="property-error">
              {error.message}
            </p>
          )}
          {error?.status === 409 && (
            <button type="button" className="text-button" onClick={onReload}>
              Reload submission
            </button>
          )}
        </form>
      )}
      {reviews.length > 0 && (
        <div className="staff-history">
          <h4>Review history</h4>
          <ol>
            {reviews.map((entry, index) => (
              <li key={index}>
                <strong>
                  {actions[entry.action]} · {entry.reviewer ?? "Local operator"}
                </strong>
                <p className="filter-note">{evidenceDate(entry.reviewed_at)}</p>
                {entry.checked_on && entry.method && (
                  <p className="filter-note">
                    {fieldCheckMethods[entry.method]} ·{" "}
                    {fieldCheckDate(entry.checked_on)}
                    {entry.checked_rent_inr &&
                      " · " + money.format(entry.checked_rent_inr)}
                    {entry.checked_availability &&
                      " · " + availability[entry.checked_availability]}
                  </p>
                )}
                <p className="staff-note">{entry.note}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
