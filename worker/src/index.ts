import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ApifyWebhook, RuntimeEnv, Incident, Snapshot } from "./types";
import { constantTimeEqual } from "./http";
import { fetchDatasetItems, fetchLastSuccessfulDataset, resolveWebhookDataset } from "./apify";
import { normalizeWazeAlerts } from "./normalize";
import { mockWazeItems } from "./mock";
import { processPushReceipts, runIncidentPipeline } from "./pipeline";
import { collectPublicSources, getSourceHealth } from "./public-sources";

const PUBLIC_SOURCE_IDS = new Set(["trafficlive", "padvark", "cityradar", "sabc_rss", "arrive_alive_rss", "enca_rss"]);
async function preserveRecent(
  env: RuntimeEnv,
  current: Incident[],
  keep: (incident: Incident) => boolean,
  now: Date,
  maxAgeMs = 15 * 60_000
): Promise<Incident[]> {
  const previous = await env.INCIDENTS.get<Snapshot>("incidents:latest", "json");
  const previousById = new Map((previous?.incidents ?? []).map((incident) => [incident.id, incident]));
  const enriched = current.map((incident) => {
    const prior = previousById.get(incident.id);
    return {
      ...incident,
      firstSeenAt: prior?.firstSeenAt ?? prior?.reportedAt ?? incident.firstSeenAt ?? incident.fetchedAt,
      lastSeenAt: incident.fetchedAt
    };
  });
  const ids = new Set(enriched.map((incident) => incident.id));
  const retained = (previous?.incidents ?? []).filter((incident) =>
    keep(incident) && !ids.has(incident.id) && now.getTime() - Date.parse(incident.fetchedAt) <= maxAgeMs
  ).map((incident) => ({
    ...incident,
    firstSeenAt: incident.firstSeenAt ?? incident.reportedAt ?? incident.fetchedAt,
    lastSeenAt: incident.lastSeenAt ?? incident.fetchedAt
  }));
  return [...enriched, ...retained];
}


const app = new Hono<{ Bindings: RuntimeEnv }>();
app.use("*", cors({ origin: "*", allowMethods: ["GET", "POST", "PATCH", "OPTIONS"], allowHeaders: ["Content-Type", "X-Apify-Webhook-Secret", "X-Webhook-Secret"] }));

const isMock = (env: RuntimeEnv): boolean => env.MOCK_MODE?.toLowerCase() === "true";
const thresholdDefault = (env: RuntimeEnv): number => {
  const value = Number(env.DEFAULT_REPORT_THRESHOLD ?? 5);
  return Number.isInteger(value) && value >= 1 && value <= 20 ? value : 5;
};

function redactErrorMessage(env: RuntimeEnv, error: unknown): string {
  let message = error instanceof Error ? error.message : "Unknown pipeline error";
  for (const secret of [env.APIFY_TOKEN, env.APIFY_WEBHOOK_SECRET]) {
    if (secret) message = message.split(secret).join("[REDACTED]");
  }
  return message
    .replace(/([?&](?:token|secret|api[_-]?key)=)[^&\s]+/gi, "$1[REDACTED]")
    .replace(/(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]/g, "[REDACTED_PUSH_TOKEN]");
}

async function recordPipelineError(env: RuntimeEnv, error: unknown, context: string): Promise<void> {
  const marker = { context, message: redactErrorMessage(env, error), at: new Date().toISOString() };
  console.error(JSON.stringify({ event: "incident_pipeline_failed", ...marker }));
  try { await env.INCIDENTS.put("meta:lastError", JSON.stringify(marker), { expirationTtl: 86_400 }); }
  catch (storageError) { console.error(JSON.stringify({ event: "pipeline_error_marker_failed", message: storageError instanceof Error ? storageError.message : "unknown" })); }
}

async function runRawPipeline(env: RuntimeEnv, items: unknown[], runId: string): Promise<void> {
  const fetchedAt = new Date();
  const normalized = await normalizeWazeAlerts(items, fetchedAt);
  const incidents = await preserveRecent(env, normalized, (item) => PUBLIC_SOURCE_IDS.has(item.source), fetchedAt);
  await runIncidentPipeline(env, incidents, runId, fetchedAt);
  await env.INCIDENTS.delete("meta:lastError");
}

async function runPublicPipeline(env: RuntimeEnv, runId: string): Promise<void> {
  const fetchedAt = new Date();
  const collected = await collectPublicSources(env, fetchedAt);
  const failedSources = new Set<string>(collected.sources.filter((source) => source.status !== "ok").map((source) => source.id));
  const incidents = await preserveRecent(env, collected.incidents, (item) =>
    item.source === "waze_apify" || item.source === "mock" || failedSources.has(item.source), fetchedAt
  );
  await runIncidentPipeline(env, incidents, runId, fetchedAt);
  await env.INCIDENTS.delete("meta:lastError");
}

async function ensureMockCycle(env: RuntimeEnv): Promise<void> {
  const cycle = Math.floor(Date.now() / 120_000);
  const runId = `mock-cycle-${cycle}`;
  const previousRun = await env.INCIDENTS.get("meta:lastMockCycleId");
  if (previousRun === runId) return;
  try {
    const fetchedAt = new Date();
    const normalized = await normalizeWazeAlerts(mockWazeItems(fetchedAt), fetchedAt);
    const mockIncidents = normalized.map((incident) => ({ ...incident, source: "mock" as const }));
    const incidents = await preserveRecent(env, mockIncidents, (item) => item.source !== "mock", fetchedAt);
    await runIncidentPipeline(env, incidents, runId, fetchedAt);
    await env.INCIDENTS.put("meta:lastMockCycleId", runId);
    await env.INCIDENTS.delete("meta:lastError");
  } catch (error) { await recordPipelineError(env, error, "mock-cycle"); }
}

app.get("/health", async (c) => {
  const lastRunAt = await c.env.INCIDENTS.get("meta:lastRunAt").catch(() => null);
  return c.json({ ok: true, version: "1.1.0", mockMode: isMock(c.env), thresholdDefault: thresholdDefault(c.env), lastRunAt, publicSourcesEnabled: c.env.PUBLIC_SOURCES_ENABLED?.toLowerCase() !== "false" });
});

app.get("/incidents", async (c) => {
  try {
    if (isMock(c.env)) await ensureMockCycle(c.env);
    const snapshot = await c.env.INCIDENTS.get<Snapshot>("incidents:latest", "json");
    const fetchedAt = snapshot?.fetchedAt ?? null;
    const age = fetchedAt ? Date.now() - new Date(fetchedAt).getTime() : Number.POSITIVE_INFINITY;
    const stale = age > 5 * 60_000;
    const includeBelow = c.req.query("includeBelow") === "1" && isMock(c.env);
    const requestedThreshold = Number(c.req.query("threshold"));
    const threshold = Number.isInteger(requestedThreshold) && requestedThreshold >= 1 && requestedThreshold <= 20
      ? requestedThreshold : thresholdDefault(c.env);
    const active = (snapshot?.incidents ?? []).filter((incident) => (snapshot?.missingRuns[incident.id] ?? 0) === 0);
    const incidents = active.filter((incident) => includeBelow || (incident.source !== "waze_apify" && incident.source !== "mock") || incident.reportCount >= threshold).sort((a, b) => b.reportedAt.localeCompare(a.reportedAt));
    return c.json({ incidents, fetchedAt, stale });
  } catch (error) {
    await recordPipelineError(c.env, error, "get-incidents");
    const snapshot = await c.env.INCIDENTS.get<Snapshot>("incidents:latest", "json").catch(() => null);
    return c.json({ incidents: (snapshot?.incidents ?? []).filter((incident) => (snapshot?.missingRuns[incident.id] ?? 0) === 0 && incident.reportCount >= thresholdDefault(c.env)), fetchedAt: snapshot?.fetchedAt ?? null, stale: true });
  }
});

app.get("/sources", async (c) => c.json({ sources: await getSourceHealth(c.env) }));

app.get("/incidents/:id", async (c) => {
  try {
    if (isMock(c.env)) await ensureMockCycle(c.env);
    const snapshot = await c.env.INCIDENTS.get<Snapshot>("incidents:latest", "json");
    const incident = snapshot?.incidents.find((item) => item.id === c.req.param("id"));
    if (!incident) return c.json({ error: "Incident not found" }, 404);
    return c.json(incident satisfies Incident);
  } catch (error) {
    await recordPipelineError(c.env, error, "get-incident");
    return c.json({ error: "Incident details are temporarily unavailable" }, 503);
  }
});

app.post("/devices", async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: "Invalid JSON body" }, 400); }
  if (typeof body !== "object" || body === null) return c.json({ error: "Invalid device payload" }, 400);
  const data = body as Record<string, unknown>;
  const token = data.token;
  const platform = data.platform;
  const override = data.thresholdOverride;
  const enabled = data.enabled !== false;
  if (data.enabled !== undefined && typeof data.enabled !== "boolean") return c.json({ error: "enabled must be boolean" }, 400);
  if (typeof token !== "string" || token.length > 512 || !/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/.test(token)) return c.json({ error: "Invalid Expo push token" }, 400);
  if (platform !== "android" && platform !== "ios") return c.json({ error: "platform must be android or ios" }, 400);
  if (override !== null && override !== undefined && (!Number.isInteger(override) || Number(override) < 1 || Number(override) > 20)) return c.json({ error: "thresholdOverride must be null or an integer from 1 to 20" }, 400);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  try {
    await c.env.DB.prepare(`INSERT INTO devices (id, token, platform, threshold_override, enabled, created_at, updated_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(token) DO UPDATE SET platform = excluded.platform, threshold_override = excluded.threshold_override,
      enabled = excluded.enabled, updated_at = excluded.updated_at, last_seen_at = excluded.last_seen_at`)
      .bind(id, token, platform, override ?? null, enabled ? 1 : 0, now, now, now).run();
    const device = await c.env.DB.prepare("SELECT id FROM devices WHERE token = ?").bind(token).first<{ id: string }>();
    return c.json({ ok: true, deviceId: device?.id }, 201);
  } catch (error) {
    console.error(JSON.stringify({ event: "device_upsert_failed", message: error instanceof Error ? error.message : "unknown" }));
    return c.json({ error: "Unable to register this device" }, 503);
  }
});

app.patch("/devices/:token", async (c) => {
  let body: unknown;
  try { body = await c.req.json(); } catch { return c.json({ error: "Invalid JSON body" }, 400); }
  if (typeof body !== "object" || body === null) return c.json({ error: "Invalid device payload" }, 400);
  const data = body as Record<string, unknown>;
  const override = data.thresholdOverride;
  const newToken = data.token;
  if (override !== null && override !== undefined && (!Number.isInteger(override) || Number(override) < 1 || Number(override) > 20)) return c.json({ error: "thresholdOverride must be null or an integer from 1 to 20" }, 400);
  if (data.enabled !== undefined && typeof data.enabled !== "boolean") return c.json({ error: "enabled must be boolean" }, 400);
  if (newToken !== undefined && (typeof newToken !== "string" || !/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/.test(newToken))) return c.json({ error: "Invalid Expo push token" }, 400);
  const token = c.req.param("token");
  try {
    const result = await c.env.DB.prepare("UPDATE devices SET token = COALESCE(?, token), threshold_override = CASE WHEN ? = 1 THEN ? ELSE threshold_override END, enabled = COALESCE(?, enabled), updated_at = ?, last_seen_at = ? WHERE token = ?")
      .bind(newToken ?? null, data.thresholdOverride === undefined ? 0 : 1, override ?? null, data.enabled === undefined ? null : data.enabled ? 1 : 0, new Date().toISOString(), new Date().toISOString(), token).run();
    if ((result.meta.changes ?? 0) === 0) return c.json({ error: "Device not found" }, 404);
    return c.json({ ok: true });
  } catch (error) {
    console.error(JSON.stringify({ event: "device_update_failed", message: error instanceof Error ? error.message : "unknown" }));
    return c.json({ error: "Unable to update this device" }, 503);
  }
});

app.post("/webhooks/apify", async (c) => {
  const configuredSecret = c.env.APIFY_WEBHOOK_SECRET;
  const providedSecret = c.req.header("x-apify-webhook-secret") ?? c.req.header("x-webhook-secret") ?? c.req.query("secret") ?? "";
  let authenticated = false;
  try {
    authenticated = Boolean(configuredSecret) && await constantTimeEqual(providedSecret, configuredSecret ?? "");
  } catch (error) {
    await recordPipelineError(c.env, error, "apify-webhook-auth");
    return c.json({ ok: false, accepted: true, error: "Webhook authentication failed internally" }, 200);
  }
  if (!authenticated) return c.json({ error: "Unauthorized" }, 401);
  try {
    if (isMock(c.env)) return c.json({ ok: true, ignored: true, mockMode: true });
    const payload = await c.req.json<ApifyWebhook>();
    if (payload.eventType !== "ACTOR.RUN.SUCCEEDED") return c.json({ ok: true, ignored: true });
    const actorId = payload.eventData?.actorId ?? payload.resource?.actorId ?? payload.resource?.actId;
    if (c.env.APIFY_ACTOR_ID && actorId && actorId !== c.env.APIFY_ACTOR_ID) return c.json({ error: "Unexpected actor" }, 401);
    const { runId, datasetId } = await resolveWebhookDataset(c.env, payload);
    const items = await fetchDatasetItems(c.env, datasetId);
    await runRawPipeline(c.env, items, runId);
    return c.json({ ok: true, runId, datasetId, itemCount: items.length });
  } catch (error) {
    await recordPipelineError(c.env, error, "apify-webhook");
    // Acknowledge processing failures to prevent an Apify retry storm. Inspect meta:lastError.
    return c.json({ ok: false, accepted: true, error: "Pipeline failed; last good snapshot retained" }, 200);
  }
});

app.notFound((c) => c.json({ error: "Not found" }, 404));

const worker = {
  fetch: app.fetch,
  async scheduled(_controller: ScheduledController, env: RuntimeEnv, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil((async () => {
      try {
        try { await processPushReceipts(env); }
        catch (error) { await recordPipelineError(env, error, "push-receipts"); }
        await runPublicPipeline(env, "public-sources-" + Math.floor(Date.now() / 60_000));
        // Optional Apify safety-net poll remains every 15 minutes; the actor webhook is still preferred.
        if (!isMock(env) && new Date().getMinutes() % 15 === 0 && env.APIFY_TOKEN && env.APIFY_ACTOR_ID) {
          const { runId, items } = await fetchLastSuccessfulDataset(env);
          await runRawPipeline(env, items, runId);
        }
      } catch (error) { await recordPipelineError(env, error, "scheduled-task"); }
    })());
  }
};

export default worker satisfies ExportedHandler<RuntimeEnv>;
