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

export interface HealthResponse {
  ok: boolean;
  version: string;
  mockMode: boolean;
  thresholdDefault: number;
  lastRunAt: string | null;
}
