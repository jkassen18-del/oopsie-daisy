import {
  parseCityRadarGeoJson,
  parsePublicHtml,
  parsePublicRss
} from "../src/public-sources";

const sources = [
  { id: "trafficlive", url: "https://trafficlive.co.za/live/", format: "html" },
  { id: "padvark", url: "https://padvark.co.za/traffic/gauteng", format: "html" },
  { id: "cityradar", url: "https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true", format: "geojson" },
  { id: "sabc_rss", url: "https://www.sabcnews.com/sabcnews/category/south-africa/feed/", format: "rss" },
  { id: "arrive_alive_rss", url: "https://www.arrivealive.co.za/rss/rsswritedynamic.aspx", format: "rss" },
  { id: "enca_rss", url: "https://www.enca.com/rss", format: "rss" }
] as const;
const MAX_BYTES = 1_500_000;

async function main(): Promise<void> {
  let failures = 0;
  for (const source of sources) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(source.url, {
        headers: {
          accept: source.format === "geojson" ? "application/geo+json, application/json" : source.format === "rss" ? "application/rss+xml, application/atom+xml, application/xml, text/xml" : "text/html",
          "user-agent": "OopsieDaisy-Prototype-SourceSmoke/1.0"
        },
        signal: controller.signal,
        redirect: "follow"
      });
      const finalUrl = new URL(response.url || source.url);
      if (finalUrl.protocol !== "https:" || finalUrl.hostname !== new URL(source.url).hostname) {
        throw new Error("unexpected or insecure redirect");
      }
      if (!response.ok) throw new Error("HTTP " + response.status);
      const text = await response.text();
      if (new TextEncoder().encode(text).byteLength > MAX_BYTES) throw new Error("response exceeds 1.5 MB");
      const now = new Date();
      const incidents = source.format === "html"
        ? parsePublicHtml(source.id, text, now)
        : source.format === "rss"
          ? parsePublicRss(text, now, source.id)
          : parseCityRadarGeoJson(JSON.parse(text) as unknown, now);
      const preview = incidents.slice(0, 2).map((incident) => incident.description.slice(0, 120)).join(" | ");
      const rawMatches = incidents.length === 0 && source.format === "html"
        ? [...text.matchAll(/.{0,60}(?:crash|accident|incident|closure|gauteng|N1|M1).{0,60}/gi)].slice(0, 4).map((match) => (match[0] ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).join(" | ")
        : "";
      process.stdout.write(source.id + ": HTTP " + response.status + ", parsed " + incidents.length + " incident/hazard records" + (preview ? " · " + preview : rawMatches ? " · HTML matches: " + rawMatches : "") + "\n");
    } catch (error) {
      failures += 1;
      process.stdout.write(source.id + ": ERROR " + (error instanceof Error ? error.message : "unknown error") + "\n");
    } finally {
      clearTimeout(timeout);
    }
  }
  if (failures) process.exitCode = 1;
}
void main();
