import Constants from "expo-constants";
import type { HealthResponse, Incident, SourceHealth } from "../types";

// `||` (not `??`): CI injects an empty string when the repository variable is unset.
const API_BASE = (process.env.EXPO_PUBLIC_API_BASE?.trim() || "http://10.0.2.2:8787").replace(/\/$/, "");
const API_BASE_VALID = /^https?:\/\/[^/\s]+/i.test(API_BASE);

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_VALID) throw new Error("This build has no valid alert-service address. Rebuild with EXPO_PUBLIC_API_BASE set to the Worker's HTTPS URL.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${API_BASE}${path}`, { ...init, signal: controller.signal, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
    if (!response.ok) throw new Error(`API request failed (${response.status})`);
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("The server took too long to respond.");
    throw error instanceof Error ? error : new Error("Unable to contact the alert service.");
  } finally {
    clearTimeout(timer);
  }
}

export async function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>("/health");
}
export async function getIncidents(threshold?: number): Promise<{ incidents: Incident[]; fetchedAt: string | null; stale: boolean }> {
  const query = threshold ? `?threshold=${encodeURIComponent(String(threshold))}` : "";
  return request(`/incidents${query}`);
}
export async function getIncident(id: string): Promise<Incident> {
  return request(`/incidents/${encodeURIComponent(id)}`);
}
export async function registerDevice(token: string, thresholdOverride: number | null, enabled: boolean, previousToken?: string | null): Promise<void> {
  if (previousToken && previousToken !== token) {
    try {
      await request(`/devices/${encodeURIComponent(previousToken)}`, { method: "PATCH", body: JSON.stringify({ token, thresholdOverride, enabled }) });
      return;
    } catch {
      // A missing old registration is recovered by the token-keyed upsert below.
    }
  }
  await request("/devices", { method: "POST", body: JSON.stringify({ token, platform: "android", thresholdOverride, enabled }) });
}
export async function updateDevice(token: string, thresholdOverride: number | null, enabled: boolean): Promise<void> {
  await request(`/devices/${encodeURIComponent(token)}`, { method: "PATCH", body: JSON.stringify({ thresholdOverride, enabled }) });
}
export function getAppVersion(): string {
  return Constants.expoConfig?.version ?? "1.0.0";
}

export async function getSources(): Promise<SourceHealth[]> {
  const result = await request<{ sources: SourceHealth[] }>("/sources");
  return result.sources;
}
