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
export interface HealthResponse {
  ok: boolean;
  version: string;
  mockMode: boolean;
  thresholdDefault: number;
  lastRunAt: string | null;
}
export interface SourceHealth {
  id: IncidentSource;
  label: string;
  enabled: boolean;
  status: "ok" | "degraded" | "backoff" | "disabled";
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  lastItemCount: number;
  consecutiveFailures: number;
  nextAttemptAt: string | null;
  error: string | null;
}
