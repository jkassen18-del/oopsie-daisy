import type { Incident, RuntimeEnv, Severity } from "./types";

export type PublicSourceId = "trafficlive" | "padvark" | "cityradar" | "arrive_alive_rss" | "liveroads_gauteng";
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
  { id: "trafficlive", label: "LiveTrafficNPC", url: "https://trafficlive.co.za/live/", format: "html", confidence: "publisher" },
  { id: "padvark", label: "Padvark Gauteng", url: "https://padvark.co.za/traffic/gauteng", format: "html", confidence: "aggregator" },
  { id: "cityradar", label: "CityRadar verified hazards", url: "https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true", format: "geojson", confidence: "community" },
  { id: "arrive_alive_rss", label: "Arrive Alive road-safety RSS", url: "https://www.arrivealive.co.za/rss/rsswritedynamic.aspx", format: "rss", confidence: "publisher" },
  { id: "liveroads_gauteng", label: "Live Roads Gauteng (SANRAL/TomTom credited)", url: "https://liveroads.co.za/province/gauteng", format: "html", confidence: "aggregator" }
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
  const monthIndex = (month: string) => ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(month.slice(0, 3).toLowerCase());
  const sast = value.match(/\bsince\s+(?:(?:mon|tue|wed|thu|fri|sat|sun)\s+)?(\d{1,2})\s+([a-z]{3,9})\s*(\d{4})?,?\s+(\d{1,2}):(\d{2})\s*SAST\b/i)
    ?? value.match(/\buntil\s+(?:(?:mon|tue|wed|thu|fri|sat|sun)\s+)?(\d{1,2})\s+([a-z]{3,9})\s*(\d{4})?,?\s+(\d{1,2}):(\d{2})\s*SAST\b/i);
  if (sast) {
    const [, day, month, yearText, hour, minute] = sast;
    const monthNumber = monthIndex(month);
    if (monthNumber >= 0) {
      let year = Number(yearText ?? now.getUTCFullYear());
      let result = new Date(Date.UTC(year, monthNumber, Number(day), Number(hour) - 2, Number(minute)));
      if (!yearText && result.getTime() > now.getTime() + 24 * 60 * 60_000) result = new Date(Date.UTC(year - 1, monthNumber, Number(day), Number(hour) - 2, Number(minute)));
      return result.toISOString();
    }
  }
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
  const dateOnly = value.match(/\b(\d{1,2})\s+([a-z]{3,9})\s+(20\d{2})\b/i);
  if (dateOnly) {
    const [, day, month, year] = dateOnly;
    const monthNumber = monthIndex(month);
    if (monthNumber >= 0) return new Date(Date.UTC(Number(year), monthNumber, Number(day), -2, 0)).toISOString();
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
function isGauteng(text: string): boolean {
  return /gauteng|johannesburg|joburg|sandton|midrand|centurion|pretoria|tshwane|kempton park|germiston|roodepoort|randburg|bedfordview|edenvale|boksburg|benoni|alberton|soweto|fourways|rosebank|rivonia|lynnwood|hatfield|menlyn|mamelodi|waterkloof|brooklyn|brakpan|springs|krugersdorp|randfontein|vereeniging|east rand|west rand/i.test(text);
}
function isIncidentText(text: string): boolean {
  return /crash|accident|collision|mva|motor vehicle accident|road closed|closure|lane(s)? closed|stationary vehicle|vehicle breakdown|breakdown|roadwork|road works|heavy traffic|slow traffic|pothole|sinkhole|road damage|traffic signal|congestion|standstill|queue|\bincident\b|\bclosed\b/i.test(text);
}
function hasRoadCode(text: string): boolean {
  return /\b(?:N|R|M)\s?\d{1,3}[A-Z]?\b/i.test(text);
}
function hasEventTimestamp(text: string): boolean {
  return /\b(?:since|until)\b.*\bSAST\b/i.test(text) || /\bupdated\s+\d+\s*(?:min|mins|minute|minutes|hr|hrs|hour|hours)\s+ago\b/i.test(text);
}
function roadFrom(text: string): string {
  const match = text.match(/\b(?:N|R|M)\s?\d{1,3}[A-Z]?\b/i);
  if (match) return match[0].replace(/\s+/g, "").toUpperCase();
  const named = text.match(/\b(?:William Nicol|Jan Smuts|Louis Botha|Malibongwe|Grayston|Rivonia|Allandale|Ben Schoeman|Nellmapius|Moloto|Old Pretoria|Pretoria Road|Main Reef)\b/i);
  return named?.[0] ?? "Road location not specified";
}
function classify(title: string, description: string): Pick<RawItem, "kind" | "severity" | "severityReason"> {
  const text = (title + " " + description).toLowerCase();
  let kind: Incident["type"] = "accident";
  if (/pothole|sinkhole|road damage|damaged signage|broken streetlight|traffic signal|road hazard/.test(text)) kind = "road_hazard";
  else if (/road ?works|roadwork|construction|maintenance/.test(text)) kind = "roadwork";
  else if (/stationary vehicle|breakdown|stalled vehicle/.test(text)) kind = "stationary_vehicle";
  else if (/heavy traffic|slow traffic|congestion|standstill|queue/.test(text)) kind = "congestion";
  else if (/accident|crash|collision|mva/.test(text)) kind = "accident";
  else if (/road closed|fully closed|all lanes closed|closure|lane(s)? closed|blocked|\bclosed\b/.test(text)) kind = "closure";

  const high = /fatal|fatality|death|multi[- ]vehicle|multiple vehicles|rollover|overturned|all lanes (?:are )?closed|fully closed|road closed|road completely closed|major crash|serious crash|severe crash/.test(text);
  const medium = /two lanes closed|multiple lanes closed|\b[2-9] lanes?\b|moderate impact|significant delays|emergency services responding/.test(text);
  const low = /minor|single vehicle|one vehicle|shoulder|left lane|right lane|one lane|single lane|\b1 lane(?:\(s\))?\b|no injuries reported/.test(text);
  const severity: Severity = high ? "high" : medium ? "medium" : low ? "low" : "unknown";
  const severityReason = high
    ? "Explicit fatality, multi-vehicle, rollover or full-closure wording in the source."
    : medium
      ? "The source describes a moderate impact or multiple-lane disruption."
      : low
        ? "The source describes a minor, single-vehicle, shoulder or single-lane event."
        : "The source does not provide enough detail to assign a severity.";
  return { kind, severity, severityReason };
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
function parseHtml(source: SourceDefinition, html: string, now: Date, pageUrl = source.url): Incident[] {
  const visible = stripMarkup(html);
  const lines = visible.split(/[\r\n]+/).map((line) => line.trim()).filter((line) => line.length > 20);
  const candidates = lines.filter((line) => {
    if (!isIncidentText(line)) return false;
    if (source.id === "trafficlive") return true;
    if (source.id === "liveroads_gauteng") return hasRoadCode(line) && isGauteng(line) && hasEventTimestamp(line);
    if (source.id === "padvark") return (isGauteng(line) || hasRoadCode(line)) && !/live speeds and incidents anywhere|search for a town|tap a road/i.test(line);
    return isGauteng(line);
  });
  const unique = [...new Set(candidates)].slice(0, 100);
  return unique.map((line) => {
    const classified = classify(line, line);
    return itemToIncident(source, {
      title: line.slice(0, 180), description: line.slice(0, 500), url: pageUrl,
      reportedAt: parseDateFromText(line, now), lat: null, lng: null, ...classified
    }, now);
  }).filter((incident) => {
    const age = now.getTime() - Date.parse(incident.reportedAt);
    const maxAge = incident.type === "roadwork" || incident.type === "closure" ? 30 * 24 * 60 * 60_000 : incident.type === "accident" ? 24 * 60 * 60_000 : 6 * 60 * 60_000;
    return age >= -5 * 60_000 && age <= maxAge;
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
      const useConditional = source.id !== "liveroads_gauteng";
      const response = await boundedFetch(source.url, accept, useConditional ? previous?.etag : null, useConditional ? previous?.lastModified : null);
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
      else {
        incidents = parseHtml(source, response.text, now);
        if (source.id === "liveroads_gauteng") {
          const roadSlugs = [...new Set([...response.text.matchAll(/href=["']\/road\/([a-z0-9-]+)["']/gi)].map((match) => match[1]))].slice(0, 5);
          const roadPages = await Promise.all(roadSlugs.map(async (slug) => {
            const roadUrl = new URL("/road/" + slug, source.url).toString();
            try {
              const roadResponse = await boundedFetch(roadUrl, "text/html");
              return parseHtml(source, roadResponse.text, now, roadUrl);
            } catch {
              return [] as Incident[];
            }
          }));
          const seen = new Set(incidents.map((incident) => normalizeIncidentText(incident.description)));
          for (const incident of roadPages.flat()) {
            const key = normalizeIncidentText(incident.description);
            if (!seen.has(key)) { incidents.push(incident); seen.add(key); }
          }
        }
      }
      const health: SourceHealth = {
        id: source.id, label: source.label, enabled: true, status: "ok", lastAttemptAt: attemptedAt,
        lastSuccessAt: attemptedAt, lastItemCount: incidents.length, consecutiveFailures: 0, nextAttemptAt: null, error: null,
        etag: response.etag, lastModified: response.lastModified
      };
      await writeHealth(env, health);
      return { incidents, health };
    } catch (error) {
      const failures = (previous?.consecutiveFailures ?? 0) + 1;
      const retryAt = new Date(now.getTime() + backoffMs(failures)).toISOString();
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
export function parsePublicHtml(id: PublicSourceId, html: string, now = new Date(), pageUrl?: string): Incident[] {
  return parseHtml(sourceDefinition(id), html, now, pageUrl);
}
export function parsePublicRss(xml: string, now = new Date(), id: "arrive_alive_rss" = "arrive_alive_rss"): Incident[] {
  return parseRss(sourceDefinition(id), xml, now);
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
  return SOURCES.map((source) => byId.get(source.id) ?? ({
    id: source.id, label: source.label, enabled: env.PUBLIC_SOURCES_ENABLED?.toLowerCase() !== "false",
    status: env.PUBLIC_SOURCES_ENABLED?.toLowerCase() === "false" ? "disabled" : "degraded",
    lastAttemptAt: null, lastSuccessAt: null, lastItemCount: 0, consecutiveFailures: 0, nextAttemptAt: null,
    error: "Waiting for first scheduled collection", etag: null, lastModified: null
  }));
}
