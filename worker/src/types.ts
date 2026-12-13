export type Severity = "low" | "medium" | "high" | "unknown";
export interface Incident {
  id: string;
  source: "waze_apify" | "mock";
  type: "accident";
  reportCount: number;
  severity: Severity;
  lat: number;
  lng: number;
  roadName: string;
  city: string | null;
  description: string;
  reportedAt: string;
  fetchedAt: string;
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
/** Wrangler generates the global Env interface from wrangler.toml. Only secrets
 * (which are intentionally absent from checked-in config) are added here. */
export type RuntimeEnv = Env & {
  APIFY_TOKEN?: string;
  APIFY_WEBHOOK_SECRET?: string;
};

export interface ApifyWebhook {
  eventType?: string;
  eventData?: { actorId?: string; actorRunId?: string };
  resource?: { id?: string; status?: string; defaultDatasetId?: string; actorId?: string; actId?: string };
  actorRunId?: string;
  datasetId?: string;
}
