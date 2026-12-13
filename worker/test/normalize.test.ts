import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { normalizeWazeAlert } from "../src/normalize";

async function fixture(name: string): Promise<unknown> {
  return JSON.parse(await readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as unknown;
}

describe("normalizeWazeAlert", () => {
  const fetchedAt = new Date("2026-12-13T17:00:00.000Z");
  it("maps uuid, location.x/y and nThumbsUp", async () => {
    const result = await normalizeWazeAlert(await fixture("waze-location-xy.json"), fetchedAt);
    expect(result).toMatchObject({ id: "waze-uuid-001", type: "accident", lat: -26.2041, lng: 28.0473, reportCount: 7, roadName: "M1", city: "Johannesburg", severity: "low" });
    expect(result?.reportedAt).toBe("2026-12-13T16:40:00.000Z");
  });
  it("maps flat legacy field names and ISO report time", async () => {
    const result = await normalizeWazeAlert(await fixture("waze-flat-legacy.json"), fetchedAt);
    expect(result).toMatchObject({ id: "legacy-accident-02", lat: -33.9249, lng: 18.4241, reportCount: 3, roadName: "N2", city: "Cape Town CBD", severity: "unknown" });
    expect(result?.reportedAt).toBe("2026-12-13T16:30:00.000Z");
  });
  it("maps location.lat/lng, reports and alertId", async () => {
    const result = await normalizeWazeAlert(await fixture("waze-location-latlng.json"), fetchedAt);
    expect(result).toMatchObject({ id: "alert-003", lat: -26.1076, lng: 28.0567, reportCount: 11, roadName: "N1", city: "Sandton", severity: "high", description: "Multi-vehicle accident reported" });
  });
  it("uses the first numeric count field when earlier variants are non-numeric", async () => {
    const result = await normalizeWazeAlert(await fixture("waze-numeric-fallback.json"), fetchedAt);
    expect(result?.reportCount).toBe(6);
  });
  it("drops non-accident and invalid coordinate rows", async () => {
    expect(await normalizeWazeAlert({ type: "JAM", lat: 0, lng: 0 })).toBeNull();
    expect(await normalizeWazeAlert({ type: "ACCIDENT", lat: 200, lng: 0 })).toBeNull();
  });
  it("falls through malformed preferred coordinate and timestamp fields", async () => {
    const result = await normalizeWazeAlert({
      type: 17,
      subtype: "ACCIDENT_MINOR",
      location: { y: "not-a-latitude", x: "not-a-longitude" },
      lat: -26.2041,
      lng: 28.0473,
      pubMillis: "not-a-date",
      reportMillis: "2026-12-13T16:45:00.000Z",
      street: 42,
      roadName: "M1",
      city: null,
      suburb: "Johannesburg"
    }, fetchedAt);
    expect(result).toMatchObject({ lat: -26.2041, lng: 28.0473, roadName: "M1", city: "Johannesburg" });
    expect(result?.reportedAt).toBe("2026-12-13T16:45:00.000Z");
  });
  it("generates a stable SHA-1 id when no actor id exists", async () => {
    const raw = { type: "ACCIDENT", lat: -26.2, lng: 28.0, pubMillis: 1797180000000 };
    const first = await normalizeWazeAlert(raw, fetchedAt);
    const second = await normalizeWazeAlert(raw, fetchedAt);
    expect(first?.id).toMatch(/^[a-f0-9]{40}$/);
    expect(first?.id).toBe(second?.id);
  });
});
