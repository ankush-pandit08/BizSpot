"use client";

import { Copy, ExternalLink, MapPin, Navigation, Sparkles } from "lucide-react";
import { useId, useRef, useState } from "react";
import type { AreaMarker } from "@/lib/area-presentation";
import {
  businessLabel,
  evidenceDate,
  locationLabel,
  type Analysis,
} from "@/lib/pilot";

export function AreaVisitActions({
  marker,
  analysis,
  onShowMap,
}: {
  marker: AreaMarker;
  analysis: Analysis;
  onShowMap: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const promptField = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const promptId = useId();
  const [copyStatus, setCopyStatus] = useState("");
  const { area, pin, title } = marker;
  const [longitude, latitude] = area.center;
  const directions = new URLSearchParams({
    api: "1",
    destination: `${latitude},${longitude}`,
  });
  const prompt = [
    "Help me plan a 20-minute site visit before deciding whether to open this business.",
    `Business: ${businessLabel(analysis)}`,
    `Area: ${title} · ${locationLabel(analysis.location)}`,
    `BizSpot map evidence date: ${analysis.source ? evidenceDate(analysis.source.dataset_timestamp) : "Unavailable"}`,
    `Mapped similar businesses: ${area.competitor_count ?? "Unknown"}`,
    `Mapped potential customer places: ${area.anchor_count ?? "Unknown"}`,
    `BizSpot map score: ${area.suitability === null ? "Unranked" : area.suitability + " out of 100"}`,
    "",
    "Give me a practical checklist for measuring foot traffic, checking visibility and access, observing similar businesses, and asking about rent. Separate map clues from what I need to verify in person. Treat missing data as unknown and avoid estimating foot traffic or rent from these counts.",
  ].join("\n");

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyStatus("Prompt copied. Paste it into Gemini when you’re ready.");
    } catch {
      promptField.current?.focus();
      promptField.current?.select();
      setCopyStatus(
        "The prompt is selected. Copy it using your device’s copy command.",
      );
    }
  }

  return (
    <div className="area-visit-actions">
      <a
        className="button"
        href={"https://www.google.com/maps/dir/?" + directions}
        target="_blank"
        rel="noreferrer"
      >
        <Navigation size={16} aria-hidden="true" /> Get directions
        <ExternalLink size={14} aria-hidden="true" />
      </a>
      <div className="area-actions">
        <button type="button" onClick={onShowMap}>
          <MapPin size={16} aria-hidden="true" /> Show pin {pin} on map
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setCopyStatus("");
            dialog.current?.showModal();
          }}
        >
          <Sparkles size={16} aria-hidden="true" /> Plan my visit with Gemini
        </button>
      </div>
      <dialog
        className="evidence-dialog visit-plan-dialog"
        ref={dialog}
        aria-labelledby={headingId}
      >
        <header>
          <h2 id={headingId}>Plan my visit with Gemini</h2>
          <form method="dialog">
            <button className="text-button" type="submit">
              Close
            </button>
          </form>
        </header>
        <div className="evidence-dialog-content">
          <p>Review the briefing, then copy and paste it into Gemini.</p>
          <label htmlFor={promptId}>Site-visit prompt</label>
          <textarea
            id={promptId}
            ref={promptField}
            value={prompt}
            readOnly
            rows={8}
          />
          <div className="visit-plan-dialog-actions">
            <button type="button" className="button" onClick={copyPrompt}>
              <Copy size={16} aria-hidden="true" /> Copy prompt
            </button>
            <a
              className="text-button"
              href="https://gemini.google.com/"
              target="_blank"
              rel="noreferrer"
            >
              Open Gemini <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
          <p role="status">{copyStatus}</p>
        </div>
      </dialog>
    </div>
  );
}
