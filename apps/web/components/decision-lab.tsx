"use client";

import { ArrowUpRight, GitCompareArrows } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { PRIORITIES, rankScenario, type Priority } from "@/lib/decision-lab";
import type { AreaMarker } from "@/lib/area-presentation";
import { businessLabel, type Analysis, type Area } from "@/lib/pilot";

function factorScore(area: Area, key: string) {
  const value = area.factors.find((factor) => factor.key === key)?.value;
  return value == null ? "Unavailable" : Math.round(value * 100) + " / 100";
}

export function DecisionLab({
  analysis,
  markers,
  onSelect,
  onReviewSource,
}: {
  analysis: Analysis;
  markers: ReadonlyMap<string, AreaMarker>;
  onSelect: (area: Area) => void;
  onReviewSource: () => void;
}) {
  const [firstId, setFirstId] = useState(analysis.areas[0]?.id);
  const [secondId, setSecondId] = useState(analysis.areas[1]?.id);
  const [priority, setPriority] = useState<Priority>("baseline");
  const baseline = useMemo(
    () => rankScenario(analysis.areas, "baseline"),
    [analysis.areas],
  );
  const scenario = useMemo(
    () =>
      priority === "baseline"
        ? baseline
        : rankScenario(analysis.areas, priority),
    [analysis.areas, baseline, priority],
  );
  const first = analysis.areas.find((area) => area.id === firstId);
  const second = analysis.areas.find((area) => area.id === secondId);
  if (!first || !second) return null;
  const left = first;
  const right = second;
  const source = analysis.source;
  const scenarioActive = priority !== "baseline";

  function label(id: string) {
    const marker = markers.get(id);
    return marker ? "Pin " + marker.pin + " · " + marker.title : "Area " + id;
  }

  function rankEntry(area: Area, comparison = scenario) {
    return comparison.find((entry) => entry.id === area.id);
  }

  function scoreChange(area: Area) {
    const entry = rankEntry(area);
    if (!entry || area.suitability === null) return "Unranked";
    const difference = entry.score - area.suitability;
    return (
      entry.score + " / 100 (" + (difference > 0 ? "+" : "") + difference + ")"
    );
  }

  const rows: { label: string; value: (area: Area) => ReactNode }[] = [
    {
      label: "Baseline suitability",
      value: (area) =>
        area.suitability === null ? "Unranked" : area.suitability + " / 100",
    },
    {
      label: "Baseline rank",
      value: (area) => rankEntry(area, baseline)?.rank ?? "Unranked",
    },
    ...(scenarioActive
      ? [
          { label: "Scenario suitability (change)", value: scoreChange },
          {
            label: "Scenario rank",
            value: (area: Area) => rankEntry(area)?.rank ?? "Unranked",
          },
        ]
      : []),
    { label: "Evidence coverage", value: (area) => area.coverage + "%" },
    {
      label: "Confidence",
      value: (area) =>
        area.confidence === "limited" ? "Limited" : "Insufficient",
    },
    {
      label: "Mapped anchors",
      value: (area) => area.anchor_count ?? "Unavailable",
    },
    {
      label: "Mapped competitors",
      value: (area) => area.competitor_count ?? "Unavailable",
    },
    {
      label: "Customer anchor factor",
      value: (area) => factorScore(area, "demand"),
    },
    {
      label: "Competition factor",
      value: (area) => factorScore(area, "competition"),
    },
    {
      label: "Public transit factor",
      value: (area) => factorScore(area, "access"),
    },
    { label: "Rent affordability", value: (area) => factorScore(area, "rent") },
  ];

  return (
    <section
      id="decision-lab"
      className="decision-lab panel"
      aria-labelledby="decision-lab-heading"
    >
      <div className="panel-heading">
        <h2 id="decision-lab-heading">
          <GitCompareArrows size={18} aria-hidden="true" /> Decision Lab
        </h2>
        <span>
          {businessLabel(analysis)} · {analysis.city}
        </span>
      </div>
      <div className="decision-lab-content">
        <p>
          Compare two areas and see how giving one factor more weight changes
          the ranking.
        </p>
        <div className="decision-controls">
          <label>
            First area
            <select
              value={left.id}
              onChange={(event) => setFirstId(event.target.value)}
            >
              {analysis.areas.map((area) => (
                <option
                  key={area.id}
                  value={area.id}
                  disabled={area.id === right.id}
                >
                  {label(area.id)}
                  {area.suitability === null ? " (unranked)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Second area
            <select
              value={right.id}
              onChange={(event) => setSecondId(event.target.value)}
            >
              {analysis.areas.map((area) => (
                <option
                  key={area.id}
                  value={area.id}
                  disabled={area.id === left.id}
                >
                  {label(area.id)}
                  {area.suitability === null ? " (unranked)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label>
            Give extra weight to
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value as Priority)}
              disabled={baseline.length === 0}
            >
              {Object.entries(PRIORITIES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                  {key === "baseline" ? "" : " (2×)"}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="decision-note">
          {baseline.length === 0
            ? "Scenario ranking needs at least one ranked area."
            : "Scenarios use the current evidence and keep unranked areas unranked. The map shows baseline scores."}{" "}
          {source && (
            <button
              className="text-button"
              type="button"
              aria-haspopup="dialog"
              onClick={onReviewSource}
            >
              Review the source and date.
            </button>
          )}
        </p>
        <table className="decision-table">
          <caption className="sr-only">Area comparison</caption>
          <thead>
            <tr>
              <th scope="col">Measure</th>
              {[left, right].map((area) => (
                <th key={area.id} scope="col">
                  <a
                    href="#suitability-map"
                    data-testid={"compare-map-" + area.id}
                    onClick={(event) => {
                      event.preventDefault();
                      onSelect(area);
                    }}
                  >
                    {label(area.id)}{" "}
                    <ArrowUpRight size={13} aria-hidden="true" />
                    <span className="sr-only"> on the map</span>
                  </a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, value }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{value(left)}</td>
                <td>{value(right)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {scenarioActive && scenario.length > 0 && (
          <div className="scenario-leaders">
            <h3>Top areas with these weights</h3>
            <ol>
              {scenario.slice(0, 3).map((entry) => (
                <li key={entry.id}>
                  <a
                    href="#suitability-map"
                    onClick={(event) => {
                      const area = markers.get(entry.id)?.area;
                      if (area) {
                        event.preventDefault();
                        onSelect(area);
                      }
                    }}
                  >
                    {label(entry.id)} · {entry.score} / 100
                  </a>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
