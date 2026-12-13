import type { ApifyWebhook, RuntimeEnv } from "./types";
import { fetchWithTimeout } from "./http";

function apiUrl(path: string, token: string): string {
  const url = new URL(`https://api.apify.com/v2/${path}`);
  url.searchParams.set("token", token);
  return url.toString();
}

export async function fetchDatasetItems(env: RuntimeEnv, datasetId: string): Promise<unknown[]> {
  if (!env.APIFY_TOKEN) throw new Error("APIFY_TOKEN is not configured");
  const response = await fetchWithTimeout(apiUrl(`datasets/${encodeURIComponent(datasetId)}/items`, env.APIFY_TOKEN) + "&clean=true&format=json", { headers: { accept: "application/json" } }, 20_000);
  if (!response.ok) throw new Error(`Apify dataset request failed (${response.status})`);
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error("Apify dataset response was not an array");
  return payload;
}

export async function resolveWebhookDataset(env: RuntimeEnv, payload: ApifyWebhook): Promise<{ runId: string; datasetId: string }> {
  const runId = payload.eventData?.actorRunId ?? payload.actorRunId ?? payload.resource?.id;
  let datasetId = payload.datasetId ?? payload.resource?.defaultDatasetId;
  if (!runId) throw new Error("Apify webhook is missing actorRunId");
  if (!datasetId) {
    if (!env.APIFY_TOKEN) throw new Error("APIFY_TOKEN is not configured");
    const response = await fetchWithTimeout(apiUrl(`actor-runs/${encodeURIComponent(runId)}`, env.APIFY_TOKEN), { headers: { accept: "application/json" } }, 10_000);
    if (!response.ok) throw new Error(`Apify run lookup failed (${response.status})`);
    const result: unknown = await response.json();
    if (typeof result !== "object" || result === null || !("data" in result)) throw new Error("Apify run lookup returned malformed data");
    const data = (result as { data?: { defaultDatasetId?: string } }).data;
    datasetId = data?.defaultDatasetId;
  }
  if (!datasetId) throw new Error("Apify run did not include a default dataset ID");
  return { runId, datasetId };
}

export async function fetchLastSuccessfulDataset(env: RuntimeEnv): Promise<{ runId: string; items: unknown[] }> {
  if (!env.APIFY_TOKEN || !env.APIFY_ACTOR_ID) throw new Error("APIFY_TOKEN or APIFY_ACTOR_ID is not configured");
  const response = await fetchWithTimeout(apiUrl(`acts/${encodeURIComponent(env.APIFY_ACTOR_ID)}/runs/last/dataset/items`, env.APIFY_TOKEN) + "&status=SUCCEEDED&clean=true&format=json", { headers: { accept: "application/json" } }, 20_000);
  if (!response.ok) throw new Error(`Apify safety-net request failed (${response.status})`);
  const items: unknown = await response.json();
  if (!Array.isArray(items)) throw new Error("Apify safety-net response was not an array");
  const runResponse = await fetchWithTimeout(apiUrl(`acts/${encodeURIComponent(env.APIFY_ACTOR_ID)}/runs/last`, env.APIFY_TOKEN) + "&status=SUCCEEDED", { headers: { accept: "application/json" } }, 10_000);
  let runId = `safety-net-${Date.now()}`;
  if (runResponse.ok) {
    const run: unknown = await runResponse.json();
    if (typeof run === "object" && run !== null && "data" in run) {
      const id = (run as { data?: { id?: string } }).data?.id;
      if (id) runId = id;
    }
  }
  return { runId, items };
}
