"use client";

import { ArrowLeft, Printer } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  businessLabel,
  evidenceDate,
  locationLabel,
  PARTIAL_COVERAGE_NOTE,
  type Analysis,
  type Area,
  type Point,
} from "@/lib/pilot";
import type { SiteVisit } from "@/lib/on-site-check";
import { VisitSummary } from "./on-site-check";
import "./analysis-report.css";

const evidenceExamples = 2;

export function AnalysisReport({
  analysis,
  completedAt,
  selectedArea,
  siteVisit,
  shortlist,
  rankedCount,
  points,
  onBack,
}: {
  analysis: Analysis;
  completedAt: string;
  selectedArea: Area | undefined;
  siteVisit: SiteVisit | null;
  shortlist: Area[];
  rankedCount: number;
  points: ReadonlyMap<string, Point>;
  onBack: () => void;
}) {
  const report = useRef<HTMLElement>(null);
  const { location, source, version } = analysis;

  useEffect(() => {
    report.current?.focus();
  }, []);

  return (
    <main
      id="main"
      className="analysis-report"
      aria-labelledby="report-heading"
      ref={report}
      tabIndex={-1}
    >
      <div className="report-actions">
        <button type="button" className="text-button" onClick={onBack}>
          <ArrowLeft aria-hidden="true" size={16} /> Back to analysis
        </button>
        <button type="button" className="button" onClick={() => window.print()}>
          <Printer aria-hidden="true" size={16} /> Print or save PDF
        </button>
      </div>
      <article className="report-sheet">
        <header className="report-heading">
          <p>BizSpot AI</p>
          <h1 id="report-heading">Business location report</h1>
          <p>
            {businessLabel(analysis)} · {locationLabel(location)}
            {analysis.nearby_radius_km &&
              " · Within " + analysis.nearby_radius_km + " km"}
          </p>
          <p className="report-muted">
            Analysis completed{" "}
            <time dateTime={completedAt}>{evidenceDate(completedAt)}</time>
          </p>
        </header>

        <section className="report-section" aria-labelledby="report-shortlist">
          <h2 id="report-shortlist">Areas to check</h2>
          {analysis.partial_coverage && (
            <p className="report-muted">{PARTIAL_COVERAGE_NOTE}</p>
          )}
          {rankedCount > 0 ? (
            <>
              <p>
                {rankedCount} of {analysis.areas.length} areas received a map
                score.{" "}
                {shortlist.length < rankedCount
                  ? "The top " + shortlist.length + " are shown below."
                  : ""}
              </p>
              <table aria-labelledby="report-shortlist">
                <thead>
                  <tr>
                    <th scope="col">Rank</th>
                    <th scope="col">Area</th>
                    <th scope="col">Map score</th>
                  </tr>
                </thead>
                <tbody>
                  {shortlist.map((area, index) => (
                    <tr key={area.id}>
                      <td>{index + 1}</td>
                      <th scope="row">
                        {area.landmark ? "Near " + area.landmark : area.name}
                        {area.landmark && <small>{area.name}</small>}
                      </th>
                      <td>{area.suitability} / 100</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p>
              {source
                ? "No areas received a score. The map data may be too old or missing nearby customer locations or similar businesses."
                : "Map evidence was unavailable for this analysis. No areas received a score."}
            </p>
          )}
        </section>

        {selectedArea && (
          <section className="report-section" aria-labelledby="report-area">
            <h2 id="report-area">Selected area · {selectedArea.name}</h2>
            {selectedArea.landmark && <p>Near {selectedArea.landmark}</p>}
            <p>
              <strong>
                {selectedArea.suitability === null
                  ? "Unranked"
                  : "Map score " + selectedArea.suitability + " / 100"}
              </strong>
              {" · "}
              {selectedArea.confidence === "limited"
                ? "Map data only"
                : "Too little evidence"}
              {" · "}
              {selectedArea.coverage}% of scoring weight supported by map data
            </p>
            <p>{selectedArea.reason}</p>
            <ul className="report-factors">
              {selectedArea.factors.map((factor) => {
                const citedPoints = factor.evidence_ids
                  .slice(0, evidenceExamples)
                  .flatMap((id) => points.get(id) ?? []);
                return (
                  <li key={factor.key}>
                    <h3>
                      {factor.label} ·{" "}
                      {factor.value === null
                        ? "Unknown"
                        : Math.round(factor.value * 100) + " / 100"}
                    </h3>
                    <p>{factor.explanation}</p>
                    {citedPoints.length > 0 && (
                      <p className="report-muted">
                        {factor.evidence_ids.length > citedPoints.length
                          ? "Example records"
                          : "Map records"}{" "}
                        ·{" "}
                        {citedPoints.map((point, index) => (
                          <span key={point.id}>
                            {index > 0 && ", "}
                            <a href={point.source_url}>
                              {point.name || point.id}
                            </a>
                          </span>
                        ))}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {siteVisit && selectedArea && (
          <section className="report-section" aria-labelledby="report-visit">
            <h2 id="report-visit">On-Site Check · {selectedArea.name}</h2>
            <p className="report-muted">
              Reported by the visitor. The map score uses map evidence.
            </p>
            <VisitSummary visit={siteVisit} />
          </section>
        )}

        <section
          className="report-section report-sources"
          aria-labelledby="report-data"
        >
          <h2 id="report-data">Sources and limitations</h2>
          {source && (
            <>
              <p>
                <a href={source.url}>{source.name}</a> · {source.license} ·{" "}
                {source.state === "snapshot"
                  ? "Saved snapshot"
                  : source.state === "cached"
                    ? "Cached data"
                    : "Live data"}
              </p>
              <p>
                Dataset dated{" "}
                <time dateTime={source.dataset_timestamp}>
                  {evidenceDate(source.dataset_timestamp)}
                </time>
                . Retrieved{" "}
                <time dateTime={source.retrieved_at}>
                  {evidenceDate(source.retrieved_at)}
                </time>
                . {source.sample_size.toLocaleString("en-IN")} mapped records in
                the analysis window.
                {source.provider_url && (
                  <>
                    {" "}
                    <a href={source.provider_url}>Data provider</a>.
                  </>
                )}
              </p>
              <p>
                {source.limitations} Individual observation dates are unknown.
              </p>
            </>
          )}
          <p>
            Place names from{" "}
            <a href="https://www.geonames.org/export/">GeoNames</a>. Scoring
            version <strong>{version}</strong>.
          </p>
          <p>
            Use map scores to shortlist areas for an On-Site Check. During your
            visit, check rents, foot traffic and property availability.
          </p>
        </section>
      </article>
    </main>
  );
}
