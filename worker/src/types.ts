export type Severity = "low" | "medium" | "high" | "unknown";
export type IncidentKind = "accident" | "road_hazard" | "closure" | "congestion" | "roadwork" | "stationary_vehicle";
export type IncidentSource = "waze_apify" | "mock" | "trafficlive" | "padvark" | "cityradar" | "sabc_rss" | "arrive_alive_rss" | "enca_rss";
export interface SourceReference { source: string; label: string; url: string; }
export interface Incident {
  id: string;
  source: IncidentSource;
  type: IncidentKind;
  reportCount: number;
  severity: Severity;
  severityReason?: string;
  lat: number | null;
  lng: number | null;
  roadName: string;
  city: string | null;
  description: string;
  reportedAt: string;
  fetchedAt: string;
  sourceUrl?: string;
  firstSeenAt?: string;
  lastSeenAt?: string;
  sourceLabel?: string;
  sourceConfidence?: "publisher" | "aggregator" | "community" | "news" | "simulation";
  sourceRefs?: SourceReference[];
}
export type AlertState = "below" | "alerted";
export interface Snapshot {
  incidents: Incident[];
  missingRuns: Record<string, number>;
  fetchedAt: string;
  runId: string;
}
export interface Device {
  id: string;
  token: string;
  platform: "android" | "ios";
  threshold_override: number | null;
  enabled: number;
}
/** Wrangler generates the global Env interface from wrangler.toml. Secrets are intentionally absent. */
export type RuntimeEnv = Env & {
  APIFY_TOKEN?: string;
  APIFY_WEBHOOK_SECRET?: string;
  PUBLIC_SOURCES_ENABLED?: string;
};
export interface ApifyWebhook {
  eventType?: string;
  eventData?: { actorId?: string; actorRunId?: string };
  resource?: { id?: string; status?: string; defaultDatasetId?: string; actorId?: string; actId?: string };
  actorRunId?: string;
  datasetId?: string;
}
