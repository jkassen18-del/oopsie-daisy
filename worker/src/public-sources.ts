import type { Incident, RuntimeEnv, Severity } from "./types";

export type PublicSourceId = "trafficlive" | "padvark" | "cityradar" | "sabc_rss";
export interface SourceHealth {
  id: PublicSourceId;
  label: string;
  enabled: boolean;
  status: "ok" | "degraded" | "backoff" | "disabled";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastItemCount: number;
  consecutiveFailures: number;
  nextAttemptAt: string | null;
  error: string | null;
  etag: string | null;
  lastModified: string | null;
}
interface SourceDefinition {
  id: PublicSourceId;
  label: string;
  url: string;
  format: "html" | "geojson" | "rss";
  confidence: "publisher" | "aggregator" | "community" | "news";
  /** Set when the publisher blocks automated collection; the source is skipped instead of retried. */
  disabledReason?: string;
}
interface RawItem {
  title: string;
  description: string;
  url: string | null;
  reportedAt: string;
  lat: number | null;
  lng: number | null;
  kind: Incident["type"];
  severity: Severity;
  severityReason: string;
}

const SOURCES: SourceDefinition[] = [
  {
    id: "trafficlive", label: "LiveTrafficNPC", url: "https://trafficlive.co.za/live/", format: "html", confidence: "publisher",
    disabledReason: "Publisher serves a bot-verification challenge to automated clients; collection disabled rather than bypassed."
  },
  { id: "padvark", label: "Padvark Gauteng", url: "https://padvark.co.za/traffic/gauteng", format: "html", confidence: "aggregator" },
  { id: "cityradar", label: "CityRadar verified hazards", url: "https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true", format: "geojson", confidence: "community" },
  { id: "sabc_rss", label: "SABC News RSS", url: "https://www.sabcnews.com/sabcnews/feed/", format: "rss", confidence: "news" }
];
const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8_000;
const HEALTH_PREFIX = "sourceHealth:";
const RETRY_BASE_MS = 30_000;
const RETRY_MAX_MS = 15 * 60_000;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "";
}
function decodeEntities(value: string): string {
  return value.replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_match, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => String.fromCodePoint(parseInt(code, 16)));
}
function stripMarkup(value: string): string {
  return decodeEntities(value.replace(/<(script|style|noscript|svg)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(?:br|\/p|\/li|\/div|\/article|\/section|\/h[1-6])\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").trim());
}
function parseDate(value: string, fallback: Date): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback.toISOString() : parsed.toISOString();
}
function parseDateFromText(value: string, now: Date): string {
  const iso = value.match(/\b20\d{2}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?\b/);
  if (iso) return parseDate(iso[0], now);
  const numeric = value.match(/\b(\d{1,2})\/(\d{1,2})\/(20\d{2})\s+(\d{1,2}):(\d{2})\b/);
  if (numeric) {
    const [, day, month, year, hour, minute] = numeric;
    return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 2, Number(minute))).toISOString();
  }
  const relative = value.match(/\b(\d{1,3})\s*(min|mins|minute|minutes|m|hr|hrs|hour|hours|h)\s*ago\b/i);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2].toLowerCase();
    const delta = /^(?:h|hr|hrs|hour|hours)$/.test(unit) ? amount * 60 * 60_000 : amount * 60_000;
    return new Date(now.getTime() - delta).toISOString();
  }
  const yesterday = value.match(/\byesterday\b[^\d]*(\d{1,2}):(\d{2})/i);
  if (yesterday) {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - 1);
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), Number(yesterday[1]) - 2, Number(yesterday[2]))).toISOString();
  }
  const clock = value.match(/\b(\d{1,2}):(\d{2})\b/);
  if (clock) {
    const result = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), Number(clock[1]) - 2, Number(clock[2])));
    if (result.getTime() > now.getTime() + 5 * 60_000) result.setUTCDate(result.getUTCDate() - 1);
    return result.toISOString();
  }
  return now.toISOString();
}
function classify(title: string, description: string): Pick<RawItem, "kind" | "severity" | "severityReason"> {
  const text = (title + " " + description).toLowerCase();
  if (/pothole|sinkhole|road damage|broken streetlight|traffic signal|damaged signage|missing sign/.test(text)) {
    return { kind: "road_hazard", severity: "unknown", severityReason: "Verified road-hazard report; accident severity is not applicable." };
  }
  if (/roadwork|road works|construction|maintenance/.test(text)) {
    return { kind: "roadwork", severity: "unknown", severityReason: "Roadworks reported; no accident severity inferred." };
  }
  if (/road closed|closure|all lanes closed|fully closed|blocked in both directions/.test(text)) {
    return { kind: "closure", severity: "high", severityReason: "Explicit road-closure wording in the source." };
  }
  if (/stationary vehicle|broken[- ]down vehicle|vehicle breakdown/.test(text)) {
    return { kind: "stationary_vehicle", severity: "low", severityReason: "Stationary or broken-down vehicle reported; no injury severity inferred." };
  }
  if (/queue|congestion|heavy traffic|slow traffic|standstill/.test(text) && !/crash|accident|collision/.test(text)) {
    return { kind: "congestion", severity: "unknown", severityReason: "Traffic congestion report; not classified as an accident." };
  }
  if (/fatal|death|died|multiple vehicle|multi[- ]vehicle|rollover|overturned|entrapped|trapped|serious crash|major crash|all lanes blocked|multiple lanes closed|\b[2-9] lanes? (?:of \d+ )?closed|truck fire/.test(text)) {
    return { kind: "accident", severity: "high", severityReason: "Explicit severe-incident wording in the source; unverified by Oopsie Daisy." };
  }
  if (/crash|accident|collision|mva|motor vehicle accident/.test(text)) {
    if (/minor|one vehicle|single vehicle|shoulder|left lane|right lane|one lane|single lane|off the road|no injuries reported/.test(text)) {
      return { kind: "accident", severity: "low", severityReason: "Source describes a limited or minor incident; unverified by Oopsie Daisy." };
    }
    return { kind: "accident", severity: "unknown", severityReason: "Accident reported, but the source does not provide enough detail to classify severity." };
  }
  return { kind: "congestion", severity: "unknown", severityReason: "Traffic item detected; event type needs confirmation." };
}
function isGauteng(text: string): boolean {
  return /gauteng|johannesburg|joburg|sandton|midrand|centurion|pretoria|kempton park|germiston|roodepoort|randburg|bedfordview|edenvale|boksburg|benoni|alberton|soweto|fourways|rosebank|rivonia|lynnwood|hatfield/i.test(text);
}
function isIncidentText(text: string): boolean {
  return /crash|accident|collision|mva|motor vehicle accident|road closed|closure|lane(s)? closed|stationary vehicle|vehicle breakdown|roadwork|road works|pothole|sinkhole|road damage|traffic signal|congestion|standstill|queue/i.test(text);
}
function roadFrom(text: string): string {
  const match = text.match(/\b(?:N|R|M)\s?\d{1,3}[A-Z]?\b/i);
  if (match) return match[0].replace(/\s+/g, "").toUpperCase();
  const named = text.match(/\b(?:William Nicol|Jan Smuts|Louis Botha|Malibongwe|Grayston|Rivonia|Allandale|Ben Schoeman|Nellmapius|Moloto|Old Pretoria|Pretoria Road|Main Reef)\b/i);
  return named?.[0] ?? "Road location not specified";
}
function itemToIncident(source: SourceDefinition, item: RawItem, now: Date): Incident {
  const normalized = (source.id + "|" + item.title + "|" + (item.url ?? "")).toLowerCase().replace(/[^a-z0-9|]+/g, " ").trim();
  return {
    id: "pub-" + source.id + "-" + normalized.slice(0, 100).replace(/\s+/g, "-"),
    source: source.id,
    type: item.kind,
    reportCount: 1,
    severity: item.severity,
    severityReason: item.severityReason,
    lat: item.lat,
    lng: item.lng,
    roadName: roadFrom(item.title + " " + item.description),
    city: "Gauteng",
    description: item.description || item.title,
    reportedAt: item.reportedAt,
    fetchedAt: now.toISOString(),
    sourceUrl: item.url ?? source.url,
    sourceLabel: source.label,
    sourceConfidence: source.confidence,
    sourceRefs: [{ source: source.id, label: source.label, url: item.url ?? source.url }],
    firstSeenAt: now.toISOString(),
    lastSeenAt: now.toISOString()
  };
}
const BOT_CHALLENGE = /request is being verified|checking your browser|cf-challenge|captcha/i;
export class SourceBlockedError extends Error {}

/** Decodes the Next.js React Server Components payload embedded as self.__next_f.push([1,"..."]) chunks. */
function nextFlightPayload(html: string): string {
  const parts: string[] = [];
  for (const match of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try { parts.push(JSON.parse(match[1]) as string); } catch { /* skip malformed chunk */ }
  }
  return parts.join("");
}
/** Returns the JSON array that starts at `start`, honouring brackets inside strings. */
function sliceJsonArray(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "[") depth += 1;
    else if (char === "]") {
      depth -= 1;
      if (depth === 0) return text.slice(start, index + 1);
    }
  }
  return null;
}
const PADVARK_KINDS: Record<string, Pick<RawItem, "kind" | "severity" | "severityReason"> | "classify"> = {
  crash: "classify",
  accident: "classify",
  roadClosed: { kind: "closure", severity: "high", severityReason: "Padvark lists this as a road closure." },
  laneClosed: { kind: "closure", severity: "unknown", severityReason: "Padvark lists a lane closure; full-road impact not stated." },
  brokenDown: { kind: "stationary_vehicle", severity: "low", severityReason: "Padvark lists a broken-down vehicle; no injury severity inferred." },
  roadworks: { kind: "roadwork", severity: "unknown", severityReason: "Padvark lists roadworks; no accident severity inferred." },
  danger: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists dangerous conditions." },
  flooding: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists flooding." },
  fog: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists fog." },
  rain: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists rain." },
  ice: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists ice." },
  wind: { kind: "road_hazard", severity: "unknown", severityReason: "Padvark lists strong wind." },
  jam: { kind: "congestion", severity: "unknown", severityReason: "Padvark rates this slow traffic as major; not classified as an accident." }
};
/** Location phrase from Padvark text such as "Crash, A Road to B Street" when no route number is present. */
function padvarkLocation(text: string): string | null {
  const match = text.match(/^[^,]+,\s*(.+?)(?:\s+to\s+|:|$)/);
  return match?.[1]?.trim().slice(0, 80) || null;
}
/** Parses Padvark's structured incident groups ({key, lines: [{text, pill}]}); returns null when absent. */
function parsePadvarkGroups(source: SourceDefinition, html: string, now: Date): Incident[] | null {
  const payload = nextFlightPayload(html);
  const marker = payload.indexOf('"groups":[');
  if (marker < 0) return null;
  const json = sliceJsonArray(payload, marker + '"groups":'.length);
  if (!json) return null;
  let groups: unknown;
  try { groups = JSON.parse(json) as unknown; } catch { return null; }
  if (!Array.isArray(groups)) return null;
  const incidents: Incident[] = [];
  for (const groupValue of groups) {
    const group = record(groupValue);
    const key = asText(group?.key);
    const mapping = PADVARK_KINDS[key];
    if (!mapping || !Array.isArray(group?.lines)) continue;
    for (const lineValue of group.lines.slice(0, 200)) {
      const line = record(lineValue);
      const text = asText(line?.text);
      const pill = asText(line?.pill).toLowerCase();
      if (text.length < 8) continue;
      if (key === "jam" && pill !== "major") continue;
      const classified = mapping === "classify" ? classify(text, text) : mapping;
      const incident = itemToIncident(source, {
        title: text.slice(0, 180), description: text.slice(0, 500), url: source.url,
        reportedAt: now.toISOString(), lat: null, lng: null, ...classified
      }, now);
      if (incident.roadName === "Road location not specified") incident.roadName = padvarkLocation(text) ?? incident.roadName;
      incidents.push(incident);
      if (incidents.length >= 150) return incidents;
    }
  }
  return incidents;
}
function parseHtml(source: SourceDefinition, html: string, now: Date): Incident[] {
  if (BOT_CHALLENGE.test(html.slice(0, 20_000)) && !/__next_f/.test(html.slice(0, 20_000))) {
    throw new SourceBlockedError("Publisher returned a bot-verification page; not bypassed");
  }
  if (source.id === "padvark") {
    const structured = parsePadvarkGroups(source, html, now);
    if (structured) return structured;
  }
  const visible = stripMarkup(html);
  const lines = visible.split(/[\r\n]+/).map((line) => line.trim()).filter((line) => line.length > 20);
  const candidates = lines.filter((line) => isIncidentText(line) && (source.id === "trafficlive" || source.id === "padvark" || isGauteng(line)));
  const unique = [...new Set(candidates)].slice(0, 100);
  return unique.map((line) => {
    const classified = classify(line, line);
    return itemToIncident(source, {
      title: line.slice(0, 180), description: line.slice(0, 500), url: source.url,
      reportedAt: parseDateFromText(line, now), lat: null, lng: null, ...classified
    }, now);
  });
}
function xmlValue(block: string, tag: string): string {
  const match = block.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + tag + ">", "i"));
  return match ? stripMarkup(match[1]) : "";
}
function parseRss(source: SourceDefinition, xml: string, now: Date): Incident[] {
  const blocks = [...xml.matchAll(/<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((match) => match[2]);
  const items: Incident[] = [];
  for (const block of blocks.slice(0, 100)) {
    const title = xmlValue(block, "title");
    const description = xmlValue(block, "description") || xmlValue(block, "summary") || xmlValue(block, "content");
    const text = title + " " + description;
    if (!isIncidentText(text) || !isGauteng(text)) continue;
    const linkMatch = block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i) ?? block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
    const link = linkMatch ? decodeEntities(linkMatch[1].trim()) : source.url;
    const date = xmlValue(block, "pubDate") || xmlValue(block, "published") || xmlValue(block, "updated");
    const classified = classify(title, description);
    items.push(itemToIncident(source, {
      title, description, url: /^https:\/\//i.test(link) ? link : source.url,
      reportedAt: parseDate(date, now), lat: null, lng: null, ...classified
    }, now));
  }
  return items;
}
function parseGeoJson(source: SourceDefinition, payload: unknown, now: Date): Incident[] {
  const root = record(payload);
  const features = Array.isArray(root?.features) ? root.features : [];
  const incidents: Incident[] = [];
  for (const featureValue of features.slice(0, 500)) {
    const feature = record(featureValue);
    const properties = record(feature?.properties) ?? {};
    const geometry = record(feature?.geometry);
    const coordinates = Array.isArray(geometry?.coordinates) ? geometry.coordinates : [];
    const lng = typeof coordinates[0] === "number" ? coordinates[0] : null;
    const lat = typeof coordinates[1] === "number" ? coordinates[1] : null;
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 || lat < -27.5 || lat > -24.5 || lng < 26 || lng > 29.8) continue;
    const title = asText(properties.title ?? properties.type ?? properties.category ?? properties.hazard_type) || "Verified road hazard";
    const description = asText(properties.description ?? properties.details ?? properties.name) || title;
    const classified = classify(title, description);
    const idValue = asText(properties.id ?? properties.uuid ?? feature?.id);
    const item: RawItem = {
      title: idValue ? title + " " + idValue : title, description, url: source.url,
      reportedAt: parseDate(asText(properties.created_at ?? properties.reported_at ?? properties.updated_at), now),
      lat, lng, ...classified
    };
    if (item.kind !== "road_hazard") {
      item.kind = "road_hazard";
      item.severity = "unknown";
      item.severityReason = "CityRadar feed is a road-hazard feed, not an accident feed.";
    }
    incidents.push(itemToIncident(source, item, now));
  }
  return incidents;
}
async function boundedFetch(url: string, accept: string, etag?: string | null, lastModified?: string | null): Promise<{ text: string; contentType: string; notModified: boolean; etag: string | null; lastModified: string | null }> {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("Only HTTPS source URLs are allowed");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { accept, "user-agent": "OopsieDaisy-Prototype/1.0 (+https://github.com/jkassen18-del/oopsie-daisy)", ...(etag ? { "if-none-match": etag } : {}), ...(lastModified ? { "if-modified-since": lastModified } : {}) },
      signal: controller.signal,
      redirect: "follow"
    });
    if (new URL(response.url || url).protocol !== "https:" || new URL(response.url || url).hostname !== parsed.hostname) throw new Error("Unexpected or insecure redirect");
    if (response.status === 304) return { text: "", contentType: response.headers.get("content-type") ?? "", notModified: true, etag: response.headers.get("etag") ?? etag ?? null, lastModified: response.headers.get("last-modified") ?? lastModified ?? null };
    if (!response.ok) throw new Error("Upstream returned HTTP " + response.status);
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > MAX_BYTES) throw new Error("Upstream response exceeds size limit");
    if (!response.body) throw new Error("Upstream response had no body");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      total += result.value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new Error("Upstream response exceeds size limit");
      }
      chunks.push(result.value);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { merged.set(chunk, offset); offset += chunk.byteLength; }
    return { text: new TextDecoder().decode(merged), contentType: response.headers.get("content-type") ?? "", notModified: false, etag: response.headers.get("etag"), lastModified: response.headers.get("last-modified") };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("Upstream request timed out");
    throw error instanceof Error ? error : new Error("Upstream request failed");
  } finally {
    clearTimeout(timer);
  }
}
function disabledHealth(source: SourceDefinition): SourceHealth {
  return {
    id: source.id, label: source.label, enabled: false, status: "disabled", lastAttemptAt: null,
    lastSuccessAt: null, lastItemCount: 0, consecutiveFailures: 0, nextAttemptAt: null,
    error: source.disabledReason ?? null, etag: null, lastModified: null
  };
}
function backoffMs(failures: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * (2 ** Math.max(0, Math.min(failures - 1, 8))));
}
async function readHealth(env: RuntimeEnv, source: SourceDefinition): Promise<SourceHealth | null> {
  return env.INCIDENTS.get<SourceHealth>(HEALTH_PREFIX + source.id, "json");
}
async function writeHealth(env: RuntimeEnv, health: SourceHealth): Promise<void> {
  await env.INCIDENTS.put(HEALTH_PREFIX + health.id, JSON.stringify(health), { expirationTtl: 7 * 24 * 60 * 60 });
}
export async function collectPublicSources(env: RuntimeEnv, now = new Date()): Promise<{ incidents: Incident[]; sources: SourceHealth[] }> {
  if (env.PUBLIC_SOURCES_ENABLED?.toLowerCase() === "false") {
    return { incidents: [], sources: SOURCES.map((source) => ({
      id: source.id, label: source.label, enabled: false, status: "disabled", lastAttemptAt: null,
      lastSuccessAt: null, lastItemCount: 0, consecutiveFailures: 0, nextAttemptAt: null, error: null, etag: null, lastModified: null
    })) };
  }
  const results = await Promise.all(SOURCES.map(async (source) => {
    if (source.disabledReason) {
      const health = disabledHealth(source);
      await writeHealth(env, health);
      return { incidents: [] as Incident[], health };
    }
    const previous = await readHealth(env, source);
    const nextAttempt = previous?.nextAttemptAt ? Date.parse(previous.nextAttemptAt) : 0;
    if (nextAttempt > now.getTime()) {
      const health = { ...(previous as SourceHealth), status: "backoff" as const };
      await writeHealth(env, health);
      return { incidents: [] as Incident[], health };
    }
    const attemptedAt = now.toISOString();
    try {
      const accept = source.format === "geojson" ? "application/geo+json, application/json" : source.format === "rss" ? "application/rss+xml, application/atom+xml, application/xml, text/xml" : "text/html";
      const response = await boundedFetch(source.url, accept, previous?.etag, previous?.lastModified);
      let incidents: Incident[];
      if (response.notModified) {
        const snapshot = await env.INCIDENTS.get<{ incidents: Incident[] }>("incidents:latest", "json");
        incidents = (snapshot?.incidents ?? []).filter((incident) => incident.source === source.id).map((incident) => ({ ...incident, fetchedAt: attemptedAt, lastSeenAt: attemptedAt }));
        const health: SourceHealth = { id: source.id, label: source.label, enabled: true, status: "ok", lastAttemptAt: attemptedAt, lastSuccessAt: attemptedAt, lastItemCount: incidents.length, consecutiveFailures: 0, nextAttemptAt: null, error: null, etag: response.etag, lastModified: response.lastModified };
        await writeHealth(env, health);
        return { incidents, health };
      }
      if (source.format === "geojson") incidents = parseGeoJson(source, JSON.parse(response.text) as unknown, now);
      else if (source.format === "rss") incidents = parseRss(source, response.text, now);
      else incidents = parseHtml(source, response.text, now);
      const health: SourceHealth = {
        id: source.id, label: source.label, enabled: true, status: "ok", lastAttemptAt: attemptedAt,
        lastSuccessAt: attemptedAt, lastItemCount: incidents.length, consecutiveFailures: 0, nextAttemptAt: null, error: null,
        etag: response.etag, lastModified: response.lastModified
      };
      await writeHealth(env, health);
      return { incidents, health };
    } catch (error) {
      const failures = (previous?.consecutiveFailures ?? 0) + 1;
      const delay = error instanceof SourceBlockedError ? RETRY_MAX_MS : backoffMs(failures);
      const retryAt = new Date(now.getTime() + delay).toISOString();
      const health: SourceHealth = {
        id: source.id, label: source.label, enabled: true, status: "degraded", lastAttemptAt: attemptedAt,
        lastSuccessAt: previous?.lastSuccessAt ?? null, lastItemCount: previous?.lastItemCount ?? 0,
        consecutiveFailures: failures, nextAttemptAt: retryAt,
        error: error instanceof Error ? error.message.slice(0, 180) : "Source request failed",
        etag: previous?.etag ?? null, lastModified: previous?.lastModified ?? null
      };
      await writeHealth(env, health);
      return { incidents: [] as Incident[], health };
    }
  }));
  return { incidents: dedupeCrossSource(results.flatMap((result) => result.incidents)), sources: results.map((result) => result.health) };
}
function normalizeIncidentText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\s+/g, " ").trim();
}
function distanceMeters(a: Incident, b: Incident): number | null {
  if (a.lat === null || a.lng === null || b.lat === null || b.lng === null) return null;
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const lat1 = radians(a.lat);
  const lat2 = radians(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function dedupeCrossSource(incidents: Incident[]): Incident[] {
  const sorted = [...incidents].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
  const output: Incident[] = [];
  for (const incident of sorted) {
    const description = normalizeIncidentText(incident.description);
    const match = output.find((candidate) => {
      if (candidate.source === incident.source || candidate.type !== incident.type) return false;
      const timeDelta = Math.abs(Date.parse(candidate.reportedAt) - Date.parse(incident.reportedAt));
      if (timeDelta > 15 * 60_000) return false;
      const distance = distanceMeters(candidate, incident);
      if (distance !== null) return distance <= 1_500;
      const candidateDescription = normalizeIncidentText(candidate.description);
      return description.length > 12 && description === candidateDescription;
    });
    if (!match) { output.push(incident); continue; }
    const refs = [...(match.sourceRefs ?? []), ...(incident.sourceRefs ?? [])]
      .filter((ref, index, all) => all.findIndex((other) => other.source === ref.source && other.url === ref.url) === index);
    match.sourceRefs = refs;
    match.reportCount = Math.max(match.reportCount, incident.reportCount, refs.length);
    match.firstSeenAt = [match.firstSeenAt, incident.firstSeenAt].filter((value): value is string => Boolean(value)).sort()[0] ?? match.firstSeenAt;
    match.lastSeenAt = [match.lastSeenAt, incident.lastSeenAt].filter((value): value is string => Boolean(value)).sort().at(-1) ?? match.lastSeenAt;
    if (match.severity !== "high" && incident.severity === "high") {
      match.severity = "high";
      match.severityReason = incident.severityReason;
    }
  }
  return output;
}
function sourceDefinition(id: PublicSourceId): SourceDefinition {
  const source = SOURCES.find((candidate) => candidate.id === id);
  if (!source) throw new Error("Unknown public source");
  return source;
}
export function parsePublicHtml(id: PublicSourceId, html: string, now = new Date()): Incident[] {
  return parseHtml(sourceDefinition(id), html, now);
}
export function parsePublicRss(xml: string, now = new Date()): Incident[] {
  return parseRss(sourceDefinition("sabc_rss"), xml, now);
}
export function parseCityRadarGeoJson(payload: unknown, now = new Date()): Incident[] {
  return parseGeoJson(sourceDefinition("cityradar"), payload, now);
}
export function classifyPublicIncident(title: string, description = title): Pick<RawItem, "kind" | "severity" | "severityReason"> {
  return classify(title, description);
}
export function dedupePublicIncidents(incidents: Incident[]): Incident[] {
  return dedupeCrossSource(incidents);
}
export async function getSourceHealth(env: RuntimeEnv): Promise<SourceHealth[]> {
  if (env.PUBLIC_SOURCES_ENABLED?.toLowerCase() === "false") return SOURCES.map((source) => ({
    id: source.id, label: source.label, enabled: false, status: "disabled", lastAttemptAt: null,
    lastSuccessAt: null, lastItemCount: 0, consecutiveFailures: 0, nextAttemptAt: null, error: null, etag: null, lastModified: null
  }));
  const stored = await env.INCIDENTS.list({ prefix: HEALTH_PREFIX });
  const byId = new Map<string, SourceHealth>();
  for (const key of stored.keys) {
    const value = await env.INCIDENTS.get<SourceHealth>(key.name, "json");
    if (value) byId.set(value.id, value);
  }
  return SOURCES.map((source) => source.disabledReason ? disabledHealth(source) : byId.get(source.id) ?? ({
    id: source.id, label: source.label, enabled: env.PUBLIC_SOURCES_ENABLED?.toLowerCase() !== "false",
    status: env.PUBLIC_SOURCES_ENABLED?.toLowerCase() === "false" ? "disabled" : "degraded",
    lastAttemptAt: null, lastSuccessAt: null, lastItemCount: 0, consecutiveFailures: 0, nextAttemptAt: null,
    error: "Waiting for first scheduled collection", etag: null, lastModified: null
  }));
}
