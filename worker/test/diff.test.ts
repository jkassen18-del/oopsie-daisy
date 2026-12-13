import { describe, expect, it } from "vitest";
import { shouldFireTransition, isStaleBackfill, shouldSuppressStaleFirstSeen, updateMissingRunCounts } from "../src/diff";
import type { Incident, Snapshot } from "../src/types";

const incident: Incident = {
  id: "accident-1", source: "waze_apify", type: "accident", reportCount: 4, severity: "unknown",
  lat: -26.2, lng: 28.0, roadName: "N1", city: "Johannesburg", description: "Accident on N1",
  reportedAt: "2026-12-13T16:59:00.000Z", fetchedAt: "2026-12-13T17:00:00.000Z"
};

describe("threshold transition logic", () => {
  it("fires once when state moves from below to threshold", () => {
    expect(shouldFireTransition({ previous: "below", reportCount: 5, threshold: 5 })).toBe(true);
    expect(shouldFireTransition({ previous: "alerted", reportCount: 8, threshold: 5 })).toBe(false);
  });
  it("does not fire on above-to-above", () => {
    expect(shouldFireTransition({ previous: "alerted", reportCount: 9, threshold: 5 })).toBe(false);
  });
  it("fires for a fresh first-seen incident at threshold", () => {
    expect(shouldFireTransition({ previous: null, reportCount: 5, threshold: 5 })).toBe(true);
  });
});

describe("backfill and missing feed handling", () => {
  it("suppresses a stale incident only when it is first seen above threshold", () => {
    const old = { ...incident, reportedAt: "2026-12-13T16:00:00.000Z", reportCount: 7 };
    const now = new Date("2026-12-13T17:00:00.000Z");
    expect(isStaleBackfill(old, now)).toBe(true);
    expect(shouldSuppressStaleFirstSeen(old, null, now)).toBe(true);
    expect(shouldSuppressStaleFirstSeen(old, "below", now)).toBe(false);
  });
  it("expires an incident after three consecutive missing runs", () => {
    const previous: Snapshot = { incidents: [incident], missingRuns: { "accident-1": 2 }, fetchedAt: "2026-12-13T17:00:00.000Z", runId: "run-2" };
    expect(updateMissingRunCounts(previous, [])).toEqual({ missingRuns: {}, expiredIds: ["accident-1"] });
  });
  it("resets absence count when an incident returns", () => {
    const previous: Snapshot = { incidents: [incident], missingRuns: { "accident-1": 2 }, fetchedAt: "2026-12-13T17:00:00.000Z", runId: "run-2" };
    expect(updateMissingRunCounts(previous, [incident])).toEqual({ missingRuns: { "accident-1": 0 }, expiredIds: [] });
  });
});
