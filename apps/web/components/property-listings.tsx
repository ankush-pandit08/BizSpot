"use client";

import { Building2, ExternalLink, RotateCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { apiPost, evidenceDate, type Position } from "@/lib/pilot";
import { fieldCheckDate, fieldCheckMethods } from "@/lib/property-feed";

const amount = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});
const number = new Intl.NumberFormat("en-IN");

type Property = {
  id: string;
  address: string;
  postal_code: string;
  latitude: number;
  longitude: number;
  monthly_rent_inr: number;
  deposit_inr: number | null;
  size_sqft: number;
  source_url: string;
  photo_url: string | null;
  public_contact: string | null;
  reviewed_at: string;
  partner_name?: string | null;
  partner_url?: string | null;
  source_updated_at?: string | null;
  field_checked_on?: string | null;
  field_check_method?: keyof typeof fieldCheckMethods | null;
};

type Listings =
  | { state: "loading" }
  | { state: "ready"; items: Property[] }
  | { state: "error"; message: string };

export function PropertyListings({
  analysisId,
  center,
}: {
  analysisId: string;
  center: Position;
}) {
  const [opened, setOpened] = useState(false);
  return (
    <details
      className="panel property-listings"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary>
        <span>
          <Building2 aria-hidden="true" size={17} /> Commercial properties
        </span>
      </summary>
      {opened && <PropertyContent analysisId={analysisId} center={center} />}
    </details>
  );
}

function PropertyContent({
  analysisId,
  center,
}: {
  analysisId: string;
  center: Position;
}) {
  const [listings, setListings] = useState<Listings>({ state: "loading" });
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    async function load() {
      try {
        const items = await apiPost<Property[]>(
          "property-listings/search",
          { analysis_id: analysisId },
          request.signal,
        );
        if (!request.signal.aborted) setListings({ state: "ready", items });
      } catch (error) {
        if (!request.signal.aborted)
          setListings({
            state: "error",
            message:
              error instanceof Error
                ? error.message
                : "Could not load properties.",
          });
      }
    }
    void load();
    return () => request.abort();
  }, [analysisId, revision]);

  return (
    <div className="property-content">
      <div className="property-header">
        <h3>Verified properties in this search</h3>
        <button
          type="button"
          className="text-button"
          disabled={listings.state === "loading"}
          onClick={() => {
            setListings({ state: "loading" });
            setRevision((value) => value + 1);
          }}
        >
          <RotateCw aria-hidden="true" size={14} /> Refresh listings
        </button>
      </div>
      {listings.state === "loading" && <p role="status">Loading properties…</p>}
      {listings.state === "error" && <p role="alert">{listings.message}</p>}
      {listings.state === "ready" &&
        (listings.items.length ? (
          <ul className="verified-property-list">
            {listings.items.map((property) => (
              <li key={property.id}>
                <h4>
                  {property.address}, {property.postal_code}
                </h4>
                <p>
                  {amount.format(property.monthly_rent_inr)} monthly asking rent
                  · {number.format(property.size_sqft)} sq ft
                </p>
                {property.deposit_inr !== null && (
                  <p>Deposit {amount.format(property.deposit_inr)}</p>
                )}
                <p className="filter-note">
                  Availability reviewed{" "}
                  <time dateTime={property.reviewed_at}>
                    {evidenceDate(property.reviewed_at)}
                  </time>
                </p>
                {property.partner_name &&
                  property.partner_url &&
                  property.source_updated_at && (
                    <p className="filter-note">
                      Reported by{" "}
                      <a
                        href={property.partner_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {property.partner_name}
                      </a>
                      {" on "}
                      <time dateTime={property.source_updated_at}>
                        {evidenceDate(property.source_updated_at)}
                      </time>
                    </p>
                  )}
                {property.field_checked_on && property.field_check_method && (
                  <p className="filter-note">
                    Rent and availability checked{" "}
                    <time dateTime={property.field_checked_on}>
                      {fieldCheckDate(property.field_checked_on)}
                    </time>
                    {" · "}
                    {fieldCheckMethods[property.field_check_method]}
                  </p>
                )}
                {property.public_contact && (
                  <p>Business contact · {property.public_contact}</p>
                )}
                <div className="property-links">
                  <a
                    href={property.source_url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Listing evidence{" "}
                    <ExternalLink aria-hidden="true" size={13} />
                  </a>
                  {property.photo_url && (
                    <a
                      href={property.photo_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Property photo{" "}
                      <ExternalLink aria-hidden="true" size={13} />
                    </a>
                  )}
                  <a
                    href={
                      "https://www.google.com/maps/search/?api=1&query=" +
                      encodeURIComponent(
                        property.latitude + "," + property.longitude,
                      )
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    View map pin <ExternalLink aria-hidden="true" size={13} />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            No verified listings are currently available from connected sources.
          </p>
        ))}
      <details className="property-submit">
        <summary>Submit a property for review</summary>
        <PropertyForm analysisId={analysisId} center={center} />
      </details>
    </div>
  );
}

function PropertyForm({
  analysisId,
  center,
}: {
  analysisId: string;
  center: Position;
}) {
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    setBusy(true);
    setError("");
    setReceipt(null);
    try {
      const result = await apiPost<{ id: string; status: "pending" }>(
        "property-listings",
        {
          analysis_id: analysisId,
          address: text("address"),
          postal_code: text("postal_code"),
          latitude: Number(text("latitude")),
          longitude: Number(text("longitude")),
          monthly_rent_inr: Number(text("monthly_rent_inr")),
          deposit_inr: text("deposit_inr") ? Number(text("deposit_inr")) : null,
          size_sqft: Number(text("size_sqft")),
          availability: text("availability"),
          source_url: text("source_url"),
          photo_url: text("photo_url") || null,
          verification_note: text("verification_note") || null,
          contact: text("contact") || null,
          share_contact: data.has("share_contact"),
          authorized: data.has("authorized"),
        },
      );
      setReceipt(result.id);
      form.reset();
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Could not submit the property.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="property-form" onSubmit={submit}>
      <p className="filter-note">
        Enter details for a commercial unit you have permission to share. Copy
        the exact coordinates from the property’s map pin.
      </p>
      <div className="property-fields">
        <label className="property-wide">
          Full unit address
          <input
            name="address"
            required
            minLength={8}
            maxLength={240}
            placeholder="e.g. Shop 12, Market Road, Pune"
          />
        </label>
        <label>
          PIN code
          <input
            name="postal_code"
            required
            inputMode="numeric"
            pattern="[1-9][0-9]{5}"
            maxLength={6}
            placeholder="e.g. 411005"
          />
        </label>
        <label>
          <span id="property-availability-label">Availability</span>
          <select
            name="availability"
            aria-labelledby="property-availability-label"
            required
            defaultValue=""
          >
            <option value="">Choose availability</option>
            <option value="available">Available</option>
            <option value="coming_soon">Coming soon</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </label>
        <label>
          Latitude
          <input
            name="latitude"
            type="number"
            min={-90}
            max={90}
            step="any"
            inputMode="decimal"
            required
            placeholder={"e.g. " + center[1].toFixed(5)}
          />
        </label>
        <label>
          Longitude
          <input
            name="longitude"
            type="number"
            min={-180}
            max={180}
            step="any"
            inputMode="decimal"
            required
            placeholder={"e.g. " + center[0].toFixed(5)}
          />
        </label>
        <label>
          Monthly asking rent (₹)
          <input
            name="monthly_rent_inr"
            type="number"
            min={1}
            max={10000000}
            required
            placeholder="e.g. 25000"
          />
        </label>
        <label>
          Size (sq ft)
          <input
            name="size_sqft"
            type="number"
            min={1}
            max={1000000}
            required
            placeholder="e.g. 450"
          />
        </label>
        <label className="property-wide">
          Public evidence link
          <input
            name="source_url"
            type="url"
            required
            maxLength={2083}
            placeholder="e.g. https://broker.example/shop-12"
            aria-describedby="property-evidence-help"
          />
        </label>
      </div>
      <p className="filter-note" id="property-evidence-help">
        Use an HTTPS listing or evidence page that a reviewer can open. Share
        material you have permission to publish.
      </p>
      <details className="property-optional">
        <summary>
          Deposit, photo and contact <span>(optional)</span>
        </summary>
        <div className="property-fields">
          <label>
            Deposit (₹)
            <input
              name="deposit_inr"
              type="number"
              min={0}
              max={50000000}
              placeholder="e.g. 50000"
            />
          </label>
          <label>
            Public photo link
            <input
              name="photo_url"
              type="url"
              maxLength={2083}
              placeholder="e.g. https://broker.example/shop-12.jpg"
            />
          </label>
          <label className="property-wide">
            Business email or phone
            <input
              name="contact"
              minLength={3}
              maxLength={120}
              placeholder="e.g. shops@example.com"
            />
          </label>
          <label className="property-consent property-wide">
            <input type="checkbox" name="share_contact" />I have permission to
            publish this business contact if approved.
          </label>
          <label className="property-wide">
            Note for the reviewer
            <textarea
              name="verification_note"
              rows={2}
              maxLength={500}
              placeholder="e.g. The owner confirmed the vacancy on 7 December."
            />
          </label>
        </div>
      </details>
      <label className="property-consent">
        <input type="checkbox" name="authorized" required />I have permission to
        submit this address and supporting links for publication after review.
      </label>
      <div>
        <button type="submit" className="button" disabled={busy}>
          {busy ? "Submitting…" : "Send for review"}
        </button>
      </div>
      {receipt && (
        <p role="status">
          Submitted for review. Your reference is <code>{receipt}</code>.
        </p>
      )}
      {error && (
        <p role="alert" className="property-error">
          {error}
        </p>
      )}
    </form>
  );
}
