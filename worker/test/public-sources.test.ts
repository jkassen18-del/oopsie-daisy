import { describe, expect, it } from "vitest";
import {
  classifyPublicIncident,
  dedupePublicIncidents,
  parseCityRadarGeoJson,
  parsePublicHtml,
  parsePublicRss
} from "../src/public-sources";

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
    const incidents = parsePublicRss(rss, now, "arrive_alive_rss");
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({
      source: "arrive_alive_rss",
      severity: "high",
      roadName: "M1",
      sourceUrl: "https://news.example.test/m1-crash"
    });
  });

  it("parses Live Roads SAST timestamps and drops stale Gauteng closures", () => {
    const html = "<header>Gauteng Traffic Now: Accidents, Road Works and Cameras</header><nav>Live Roads Gauteng Western Cape KZN N1 N3 Cameras Road works</nav><li>N3 Johannesburg to Durban Accident on the N3 between Geldenhuys Interchange and Elands Interchange. Since Tue 15 Dec, 13:50 SAST. Updated 24 min ago.</li><li>R21 Incident Closed in Kempton Park on the R21 since 20 Nov 2024, 18:34 SAST.</li>";
    const incidents = parsePublicHtml("liveroads_gauteng", html, now, "https://liveroads.co.za/road/n3");
    expect(incidents).toHaveLength(1);
    expect(Date.parse(incidents[0]!.reportedAt)).toBe(Date.parse("2026-12-15T11:50:00.000Z"));
  });

  it("does not treat a Live Roads route overview as an incident", () => {
    const html = "<p>The N3 runs from Johannesburg over Van Reenen's Pass to Harrismith, Pietermaritzburg and Durban. Accidents, breakdowns, road works and closures on the N3 where SANRAL's traffic centres watch it, updated 1.</p>";
    expect(parsePublicHtml("liveroads_gauteng", html, now)).toHaveLength(0);
  });

  it("supports Arrive Alive road-safety RSS and keeps Gauteng-only articles", () => {
    const rss = "<rss><channel><item><title>Motorbike accident in Lynnwood</title><description>Motorbike accident on a Pretoria road in Lynnwood, Gauteng.</description><link>https://www.arrivealive.co.za/article</link><pubDate>Tue, 15 Dec 2026 11:45:00 GMT</pubDate></item><item><title>Crash in Durban</title><description>KwaZulu-Natal crash report.</description><link>https://www.arrivealive.co.za/durban</link></item></channel></rss>";
    const incidents = parsePublicRss(rss, now, "arrive_alive_rss");
    expect(incidents).toHaveLength(1);
    expect(incidents[0]).toMatchObject({ source: "arrive_alive_rss", sourceLabel: "Arrive Alive road-safety RSS", severity: "unknown" });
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
});
