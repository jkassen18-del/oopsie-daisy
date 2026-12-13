import type { Incident, Severity } from "./types";

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const firstValue = (...values: unknown[]): unknown => values.find((value) => value !== undefined && value !== null && value !== "");
function firstString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}
function numeric(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return null;
}
function firstNumeric(...values: unknown[]): number | null {
  for (const value of values) {
    const parsed = numeric(value);
    if (parsed !== null) return parsed;
  }
  return null;
}
function parseTimestamp(value: unknown): string | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const numericValue = numeric(value);
  const date = new Date(numericValue === null ? value : numericValue);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
function firstTimestamp(fallback: Date, ...values: unknown[]): string {
  for (const value of values) {
    const parsed = parseTimestamp(value);
    if (parsed) return parsed;
  }
  return fallback.toISOString();
}
function severityFrom(subtype: unknown): Severity {
  if (typeof subtype !== "string") return "unknown";
  const value = subtype.toUpperCase();
  if (/MAJOR|SEVERE|SERIOUS|HIGH/.test(value)) return "high";
  if (/MODERATE|MEDIUM/.test(value)) return "medium";
  if (/MINOR|LOW/.test(value)) return "low";
  return "unknown";
}
async function sha1(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Defensive adapter for Apify actor item field variants. Returns null for non-accident rows. */
export async function normalizeWazeAlert(rawValue: unknown, fetchedAt = new Date()): Promise<Incident | null> {
  if (!isRecord(rawValue)) return null;
  const location = isRecord(rawValue.location) ? rawValue.location : {};
  const typeValue = firstString(rawValue.type, rawValue.subtype, rawValue.alertType);
  if (!typeValue || !typeValue.toUpperCase().includes("ACCIDENT")) return null;
  // Skip malformed higher-priority fields and continue through the supported variants.
  const lat = firstNumeric(location.y, rawValue.lat, location.lat);
  const lng = firstNumeric(location.x, rawValue.lng, location.lng);
  if (lat === null || lng === null || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  const reportCount = Math.max(0, firstNumeric(rawValue.nThumbsUp, rawValue.thumbsUp, rawValue.reports, rawValue.reportCount, rawValue.confidence) ?? 0);
  const subtype = firstString(rawValue.subtype, rawValue.alertType, typeValue);
  const roadName = firstString(rawValue.street, rawValue.road, rawValue.roadName) ?? "Unknown road";
  const city = firstString(rawValue.city, rawValue.suburb, rawValue.neighborhood);
  const reportedValue = firstValue(rawValue.pubMillis, rawValue.reportMillis, rawValue.publishDate);
  const suppliedId = firstValue(rawValue.uuid, rawValue.id, rawValue.alertId);
  const normalizedId = typeof suppliedId === "string" && suppliedId.trim()
    ? suppliedId.trim()
    : typeof suppliedId === "number" && Number.isFinite(suppliedId) ? String(suppliedId) : null;
  const id = normalizedId ?? await sha1(`${lat.toFixed(6)}|${lng.toFixed(6)}|${typeValue.toUpperCase()}|${String(reportedValue ?? "")}`);
  const descriptionValue = firstString(rawValue.description, rawValue.message);
  return {
    id,
    source: "waze_apify",
    type: "accident",
    reportCount,
    severity: severityFrom(subtype),
    lat,
    lng,
    roadName,
    city,
    description: descriptionValue ?? `Accident reported on ${roadName}`,
    reportedAt: firstTimestamp(fetchedAt, rawValue.pubMillis, rawValue.reportMillis, rawValue.publishDate),
    fetchedAt: fetchedAt.toISOString()
  };
}

export async function normalizeWazeAlerts(items: unknown[], fetchedAt = new Date()): Promise<Incident[]> {
  const normalized = await Promise.all(items.map((item) => normalizeWazeAlert(item, fetchedAt)));
  return normalized.filter((item): item is Incident => item !== null);
}
