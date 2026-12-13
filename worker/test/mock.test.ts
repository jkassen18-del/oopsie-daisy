import { describe, expect, it } from "vitest";
import { mockWazeItems } from "../src/mock";

describe("mock Apify feed", () => {
  it("creates 12 South African accident records with nThumbsUp values from 1 through 12", () => {
    const rows = mockWazeItems(new Date("2026-12-13T17:00:00.000Z")) as Array<Record<string, unknown>>;
    const counts = rows.map((row) => row.nThumbsUp).sort((a, b) => Number(a) - Number(b));
    expect(rows).toHaveLength(12);
    expect(counts).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
    expect(rows.every((row) => row.type === "ACCIDENT")).toBe(true);
  });
  it("advances confirmation counts on a two-minute cycle", () => {
    const first = mockWazeItems(new Date("2026-12-13T17:00:00.000Z")) as Array<Record<string, unknown>>;
    const second = mockWazeItems(new Date("2026-12-13T17:02:00.000Z")) as Array<Record<string, unknown>>;
    expect(first[0]?.nThumbsUp).not.toBe(second[0]?.nThumbsUp);
  });
});
