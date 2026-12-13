import type { AlertState, Incident, Snapshot } from "./types";

export interface TransitionInput { previous: AlertState | null; reportCount: number; threshold: number; }
export function shouldFireTransition({ previous, reportCount, threshold }: TransitionInput): boolean {
  return reportCount >= threshold && previous !== "alerted";
}

export function isStaleBackfill(incident: Incident, now: Date, staleMinutes = 30): boolean {
  return incident.reportCount > 0 && new Date(incident.reportedAt).getTime() < now.getTime() - staleMinutes * 60_000;
}

export function shouldSuppressStaleFirstSeen(incident: Incident, previous: AlertState | null, now: Date): boolean {
  return previous === null && isStaleBackfill(incident, now);
}

export function updateMissingRunCounts(previous: Snapshot | null, current: Incident[]): { missingRuns: Record<string, number>; expiredIds: string[] } {
  const currentIds = new Set(current.map((incident) => incident.id));
  const missingRuns: Record<string, number> = {};
  const expiredIds: string[] = [];
  if (!previous) return { missingRuns, expiredIds };
  for (const oldIncident of previous.incidents) {
    if (currentIds.has(oldIncident.id)) continue;
    const count = (previous.missingRuns[oldIncident.id] ?? 0) + 1;
    if (count >= 3) expiredIds.push(oldIncident.id);
    else missingRuns[oldIncident.id] = count;
  }
  for (const incident of current) missingRuns[incident.id] = 0;
  return { missingRuns, expiredIds };
}
