import type { Area } from "./pilot";

export const PRIORITIES = {
  baseline: "Baseline weights",
  demand: "Customer anchors",
  competition: "Mapped competition",
  access: "Public transit",
} as const;

export type Priority = keyof typeof PRIORITIES;
type RankedArea = { id: string; name: string; score: number; coverage: number };

export function scenarioScore(area: Area, priority: Priority): number | null {
  if (area.suitability === null || priority === "baseline") {
    return area.suitability;
  }

  const priorityFactor = area.factors.find((factor) => factor.key === priority);
  if (!priorityFactor || priorityFactor.value === null) {
    return area.suitability;
  }

  let weighted = 0;
  let supportedWeight = 0;
  for (const factor of area.factors) {
    if (factor.value === null) continue;
    const weight = factor.weight * (factor.key === priority ? 2 : 1);
    weighted += factor.value * weight;
    supportedWeight += weight;
  }

  return Math.round((100 * weighted) / supportedWeight);
}

export function rankScenario(areas: Area[], priority: Priority) {
  const ranked: RankedArea[] = [];
  for (const area of areas) {
    const score = scenarioScore(area, priority);
    if (score !== null) {
      ranked.push({
        id: area.id,
        name: area.name,
        score,
        coverage: area.coverage,
      });
    }
  }
  ranked.sort(
    (a, b) =>
      b.score - a.score || b.coverage - a.coverage || a.id.localeCompare(b.id),
  );
  return ranked.map((area, index) => ({ ...area, rank: index + 1 }));
}
