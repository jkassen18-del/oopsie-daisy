import {
  parseCityRadarGeoJson,
  parsePublicHtml,
  parsePublicRss
} from "../src/public-sources";

const sources = [
  { id: "trafficlive", url: "https://trafficlive.co.za/live/", format: "html" },
  { id: "padvark", url: "https://padvark.co.za/traffic/gauteng", format: "html" },
  { id: "cityradar", url: "https://pzdztwjcxortmzsvnoxu.supabase.co/functions/v1/public-road-hazards?verified=true", format: "geojson" },
  { id: "arrive_alive_rss", url: "https://www.arrivealive.co.za/rss/rsswritedynamic.aspx", format: "rss" },
  { id: "liveroads_gauteng", url: "https://liveroads.co.za/province/gauteng", format: "html" }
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
      const scriptUrls = source.id === "liveroads_gauteng" && incidents.length === 0
        ? [...text.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].slice(0, 8).map((match) => match[1]).join(" | ")
        : "";
      const dataHints = source.id === "liveroads_gauteng" && incidents.length === 0
        ? [...text.matchAll(/.{0,60}(?:roadName|road_name|eventType|event_type|incidentId|incident_id|trafficEvent|traffic_event).{0,80}/gi)].slice(0, 6).map((match) => (match[0] ?? "").replace(/\s+/g, " ").trim()).join(" | ")
        : "";
      const eventHints = source.id === "liveroads_gauteng" && incidents.length === 0
        ? [...text.matchAll(/.{0,70}(?:accident on|breakdown on|heavy traffic on|road works on|N1|N3|M1|M2|R21).{0,100}/gi)].slice(0, 8).map((match) => (match[0] ?? "").replace(/\\s+/g, " ").trim()).join(" | ")
        : "";
      const flightIndex = source.id === "liveroads_gauteng" && incidents.length === 0 ? text.indexOf("__next_f.push") : -1;
      const flightHint = flightIndex >= 0 ? text.slice(flightIndex, flightIndex + 900).replace(/\s+/g, " ") : "";
      let roadPageSummary = "";
      if (source.id === "liveroads_gauteng" && incidents.length === 0) {
        const roadSlugs = [...text.matchAll(/href=["']\/road\/([a-z0-9-]+)["']/gi)].slice(0, 5).map((match) => match[1]);
        const roadResults = await Promise.all(roadSlugs.map(async (slug) => {
          const roadController = new AbortController();
          const roadTimeout = setTimeout(() => roadController.abort(), 6_000);
          try {
            const roadUrl = new URL("/road/" + slug, finalUrl).toString();
            const roadResponse = await fetch(roadUrl, { headers: { "user-agent": "OopsieDaisy-Prototype-SourceSmoke/1.0" }, signal: roadController.signal });
            if (!roadResponse.ok) return slug + ": HTTP " + roadResponse.status;
            const roadHtml = await roadResponse.text();
            if (new TextEncoder().encode(roadHtml).byteLength > MAX_BYTES) return slug + ": response exceeds 1.5 MB";
            const roadIncidents = parsePublicHtml("liveroads_gauteng", roadHtml, now, roadUrl);
            return slug + ": " + roadIncidents.length + " " + roadIncidents.slice(0, 3).map((incident) => incident.description.slice(0, 220)).join(" || ");
          } catch (error) {
            return slug + ": " + (error instanceof Error ? error.message : "fetch failed");
          } finally {
            clearTimeout(roadTimeout);
          }
        }));
        roadPageSummary = roadResults.join(" | ");
      }
      let clientPaths = "";
      if (source.id === "liveroads_gauteng" && incidents.length === 0) {
        const pageChunk = text.match(/static\/chunks\/app\/province\/[^"\s]+page-[^"\s]+\.js/)?.[0];
        if (pageChunk) {
          const chunkUrl = new URL("/_next/" + pageChunk, finalUrl).toString();
          const chunkResponse = await fetch(chunkUrl, { headers: { "user-agent": "OopsieDaisy-Prototype-SourceSmoke/1.0" }, signal: controller.signal });
          if (chunkResponse.ok) {
            const chunkText = await chunkResponse.text();
            const paths = [...chunkText.matchAll(/"(\/[^"]*(?:api|traffic|incident|event)[^"]*)"/gi)].slice(0, 12).map((match) => match[1]);
            clientPaths = paths.join(" | ");
          }
        }
      }
      const diagnostic = [rawMatches, scriptUrls ? "scripts: " + scriptUrls : "", dataHints ? "data: " + dataHints : "", eventHints ? "events: " + eventHints : "", flightHint ? "next: " + flightHint : "", clientPaths ? "client paths: " + clientPaths : "", roadPageSummary ? "road pages: " + roadPageSummary : ""].filter(Boolean).join(" · ");
      process.stdout.write(source.id + ": HTTP " + response.status + ", parsed " + incidents.length + " incident/hazard records" + (preview ? " · " + preview : diagnostic ? " · HTML matches: " + diagnostic : "") + "\n");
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
