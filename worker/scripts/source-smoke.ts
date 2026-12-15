import {
  parseCityRadarGeoJson,
  parsePublicHtml,
  parsePublicRss
} from "../src/public-sources";

const sources = [
  // trafficlive is disabled in src/public-sources.ts: the publisher serves a bot-verification challenge.
  { id: "padvark", url: "https://padvark.co.za/traffic/gauteng", format: "html" },
  { id: "cityradar", url: "https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true", format: "geojson" },
  { id: "sabc_rss", url: "https://www.sabcnews.com/sabcnews/feed/", format: "rss" }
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
      const count = source.format === "html"
        ? parsePublicHtml(source.id, text, now).length
        : source.format === "rss"
          ? parsePublicRss(text, now).length
          : parseCityRadarGeoJson(JSON.parse(text) as unknown, now).length;
      process.stdout.write(source.id + ": HTTP " + response.status + ", parsed " + count + " incident/hazard records\n");
      if (count === 0) process.stdout.write(source.id + ": WARNING parser returned zero records; check page structure\n");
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
