import { describe, expect, it } from "vitest";
import {
  classifyPublicIncident,
  dedupePublicIncidents,
  parseCityRadarGeoJson,
  parsePublicHtml,
  parsePublicRss,
  getSourceHealth,
  SourceBlockedError
} from "../src/public-sources";
import type { RuntimeEnv } from "../src/types";

function padvarkPage(groups: unknown): string {
  const flight = '7:["$","section",null,{"groups":' + JSON.stringify(groups) + '}]';
  return "<html><body><h2>Incidents</h2><script>self.__next_f.push([1," + JSON.stringify(flight) + "])</script></body></html>";
}

const now = new Date("2026-12-15T12:00:00.000Z");

describe("public traffic source adapters", () => {
  it("extracts Gauteng incident rows from a public HTML page", () => {
    const html = "<html><body><h2>Gauteng</h2><div>Crash on N1 Northbound after Malibongwe Drive. Left lane closed.</div></body></html>";
    const incidents = parsePublicHtml("trafficlive", html, now);
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({
      source: "trafficlive",
      type: "accident",
      severity: "low",
      roadName: "N1",
      lat: null,
      lng: null
    });
  });

  it("parses relative source timestamps instead of treating old incidents as newly reported", () => {
    const html = "<div>Crash on M1 Northbound near Sandton. 10 minutes ago.</div>";
    const incidents = parsePublicHtml("trafficlive", html, now);
    expect(incidents).toHaveLength(1);
    expect(Date.parse(incidents[0]!.reportedAt)).toBe(now.getTime() - 10 * 60_000);
  });

  it("extracts Gauteng accident articles from RSS and preserves article links", () => {
    const rss = "<rss><channel><item><title>Fatal crash on the M1 in Sandton</title><description>Emergency services are responding in Gauteng.</description><link>https://news.example.test/m1-crash</link><pubDate>Tue, 15 Dec 2026 11:45:00 GMT</pubDate></item></channel></rss>";
    const incidents = parsePublicRss(rss, now);
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({
      source: "sabc_rss",
      severity: "high",
      roadName: "M1",
      sourceUrl: "https://news.example.test/m1-crash"
    });
  });

  it("keeps verified CityRadar hazards in Gauteng and excludes out-of-area features", () => {
    const payload = {
      type: "FeatureCollection",
      features: [
        { id: "gp-1", properties: { category: "Pothole", description: "Verified pothole" }, geometry: { type: "Point", coordinates: [28.05, -26.2] } },
        { id: "wc-1", properties: { category: "Pothole", description: "Cape Town pothole" }, geometry: { type: "Point", coordinates: [18.42, -33.92] } }
      ]
    };
    const incidents = parseCityRadarGeoJson(payload, now);
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({ source: "cityradar", type: "road_hazard", severity: "unknown", lat: -26.2, lng: 28.05 });
  });

  it("uses conservative MAJOR/MINOR/UNKNOWN classification", () => {
    expect(classifyPublicIncident("Fatal multi-vehicle crash on N3").severity).toBe("high");
    expect(classifyPublicIncident("Minor collision on M1 shoulder").severity).toBe("low");
    expect(classifyPublicIncident("Accident on N1").severity).toBe("unknown");
  });

  it("deduplicates cross-source reports on the same road and time window", () => {
    const first = parsePublicHtml("trafficlive", "<div>Crash on N1 Northbound after Malibongwe Drive. Left lane closed.</div>", now)[0];
    const second = { ...first, id: "padvark-test", source: "padvark" as const, sourceLabel: "Padvark", sourceRefs: [{ source: "padvark", label: "Padvark", url: "https://padvark.co.za/traffic/gauteng" }] };
    const deduped = dedupePublicIncidents([first, second]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0]?.sourceRefs).toHaveLength(2);
  });

  it("parses Padvark structured incident groups and keeps only major slow traffic", () => {
    const html = padvarkPage([
      { key: "crash", heading: "Crashes (2)", lines: [
        { text: "Crash, The Reeds Ext 38 to Brakfontein Road", tone: "red", pill: "crash" },
        { text: "Crash on the N1 [northbound], Rivonia Road to Malibongwe Drive", tone: "red", pill: "crash" }
      ] },
      { key: "roadClosed", heading: "Road closures (1)", lines: [
        { text: "Road closed on the M57, 10th Street (M57) to 32nd Street (M57)", tone: "dark", pill: "closed" }
      ] },
      { key: "jam", heading: "Slow traffic (2)", lines: [
        { text: "Slow traffic on the N12, R21 (N12) to Atlas Road (N12): about 14 minutes delay, 3.2 km", tone: "red", pill: "major" },
        { text: "Slow traffic on the M1, Grayston to Marlboro: about 2 minutes delay", tone: "amber", pill: "minor" }
      ] },
      { key: "unknownKind", heading: "Other", lines: [{ text: "Something unmapped happened here", pill: "x" }] }
    ]);
    const incidents = parsePublicHtml("padvark", html, now);
    expect(incidents.map((incident) => incident.type)).toEqual(["accident", "accident", "closure", "congestion"]);
    expect(incidents[0]).toMatchObject({ source: "padvark", roadName: "The Reeds Ext 38", lat: null, lng: null });
    expect(incidents[1]).toMatchObject({ roadName: "N1" });
    expect(incidents[2]).toMatchObject({ roadName: "M57", severity: "high" });
    expect(incidents[3]).toMatchObject({ roadName: "N12", severity: "unknown" });
    expect(new Set(incidents.map((incident) => incident.id)).size).toBe(4);
  });

  it("falls back to text parsing when the Padvark payload has no incident groups", () => {
    const incidents = parsePublicHtml("padvark", "<div>Crash on N1 Northbound after Malibongwe Drive. Left lane closed.</div>", now);
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({ source: "padvark", type: "accident" });
  });

  it("reports a bot-verification page as blocked instead of parsing it", () => {
    const html = "<html><title>One moment, please...</title><div>Please wait while your request is being verified...</div></html>";
    expect(() => parsePublicHtml("padvark", html, now)).toThrow(SourceBlockedError);
  });

  it("marks TrafficLive as disabled with the reason in source health", async () => {
    const kv = { list: async () => ({ keys: [] }), get: async () => null } as unknown as KVNamespace;
    const sources = await getSourceHealth({ INCIDENTS: kv } as unknown as RuntimeEnv);
    const trafficlive = sources.find((source) => source.id === "trafficlive");
    expect(trafficlive).toMatchObject({ enabled: false, status: "disabled" });
    expect(trafficlive?.error).toMatch(/bot-verification/);
    expect(sources.find((source) => source.id === "padvark")?.status).not.toBe("disabled");
  });
});
