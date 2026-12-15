import type { Device, RuntimeEnv, Incident, Snapshot } from "./types";
import { shouldFireTransition, shouldSuppressStaleFirstSeen, updateMissingRunCounts } from "./diff";
import { sendPushMessages, type PushMessage } from "./push";

const SNAPSHOT_KEY = "incidents:latest";
const ALERT_TTL_SECONDS = 6 * 60 * 60;
const CLAIM_LEASE_MS = 2 * 60 * 1000;

function defaultThreshold(env: RuntimeEnv): number {
  const value = Number(env.DEFAULT_REPORT_THRESHOLD ?? 5);
  return Number.isInteger(value) && value >= 1 && value <= 20 ? value : 5;
}

async function getDevices(env: RuntimeEnv): Promise<Device[]> {
  const result = await env.DB.prepare("SELECT id, token, platform, threshold_override, enabled FROM devices WHERE enabled = 1").all<Device>();
  return result.results ?? [];
}

async function claimAlert(env: RuntimeEnv, incidentId: string, deviceId: string, now: Date): Promise<boolean> {
  const claimKey = `${incidentId}:${deviceId}`;
  const nowIso = now.toISOString();
  const insert = await env.DB.prepare(
    "INSERT OR IGNORE INTO alert_claims (claim_key, incident_id, device_id, status, claimed_at) VALUES (?, ?, ?, 'pending', ?)"
  ).bind(claimKey, incidentId, deviceId, nowIso).run();
  if ((insert.meta.changes ?? 0) > 0) return true;
  const existing = await env.DB.prepare("SELECT status, claimed_at FROM alert_claims WHERE claim_key = ?").bind(claimKey).first<{ status: string; claimed_at: string }>();
  if (!existing || existing.status === "sent") return false;
  const previousTime = new Date(existing.claimed_at).getTime();
  if (now.getTime() - previousTime < CLAIM_LEASE_MS) return false;
  const reclaimed = await env.DB.prepare(
    "UPDATE alert_claims SET claimed_at = ? WHERE claim_key = ? AND status = 'pending' AND claimed_at = ?"
  ).bind(nowIso, claimKey, existing.claimed_at).run();
  return (reclaimed.meta.changes ?? 0) > 0;
}

async function setClaimSent(env: RuntimeEnv, incidentId: string, deviceId: string, now: Date): Promise<void> {
  await env.DB.prepare("UPDATE alert_claims SET status = 'sent', sent_at = ? WHERE claim_key = ?")
    .bind(now.toISOString(), `${incidentId}:${deviceId}`).run();
}

async function persistReceipts(env: RuntimeEnv, tickets: Array<{ id: string; to: string }>, devices: Device[], now: Date): Promise<void> {
  const byToken = new Map(devices.map((device) => [device.token, device.id]));
  const statements = tickets.flatMap((ticket) => {
    const deviceId = byToken.get(ticket.to);
    return deviceId ? [env.DB.prepare("INSERT OR IGNORE INTO push_receipts (ticket_id, device_id, created_at) VALUES (?, ?, ?)").bind(ticket.id, deviceId, now.toISOString())] : [];
  });
  if (statements.length) await env.DB.batch(statements);
}

export async function runIncidentPipeline(env: RuntimeEnv, incidents: Incident[], runId: string, now = new Date()): Promise<{ incidentCount: number; notificationsQueued: number; expiredCount: number }> {
  const previous = await env.INCIDENTS.get<Snapshot>(SNAPSHOT_KEY, "json");
  const currentById = new Map(incidents.map((incident) => [incident.id, incident]));
  const { missingRuns, expiredIds } = updateMissingRunCounts(previous, incidents);
  for (const expiredId of expiredIds) {
    const keys = await env.INCIDENTS.list({ prefix: `alertState:${expiredId}:` });
    await Promise.all(keys.keys.map((key) => env.INCIDENTS.delete(key.name)));
    await env.INCIDENTS.delete(`alertState:${expiredId}`);
  }

  let devices: Device[] = [];
  try { devices = await getDevices(env); }
  catch (error) { console.error(JSON.stringify({ event: "device_lookup_failed", message: error instanceof Error ? error.message : "unknown" })); }
  const defaultValue = defaultThreshold(env);
  const pushes: PushMessage[] = [];
  const pushDevices: Device[] = [];
  let notificationsQueued = 0;

  for (const incident of currentById.values()) {
    for (const device of devices) {
      const threshold = device.threshold_override ?? defaultValue;
      const stateKey = `alertState:${incident.id}:${device.id}`;
      const stateValue = await env.INCIDENTS.get(stateKey);
      const previousState = stateValue === "below" || stateValue === "alerted" ? stateValue : null;
      const staleFirstSeen = shouldSuppressStaleFirstSeen(incident, previousState, now);
      const isPublicIncident = incident.source !== "waze_apify" && incident.source !== "mock";
      const publicFirstSeen = isPublicIncident && !previousState && ["accident", "closure", "stationary_vehicle"].includes(incident.type);
      const shouldAlert = publicFirstSeen || shouldFireTransition({ previous: previousState, reportCount: incident.reportCount, threshold });

      if (!shouldAlert) {
        if (!previousState) await env.INCIDENTS.put(stateKey, incident.reportCount >= threshold ? "alerted" : "below", { expirationTtl: ALERT_TTL_SECONDS });
        else if (previousState === "below" && incident.reportCount < threshold) await env.INCIDENTS.put(stateKey, "below", { expirationTtl: ALERT_TTL_SECONDS });
        continue;
      }
      if (staleFirstSeen) {
        await env.INCIDENTS.put(stateKey, "alerted", { expirationTtl: ALERT_TTL_SECONDS });
        continue;
      }
      const claimed = await claimAlert(env, incident.id, device.id, now);
      if (!claimed) continue;
      pushes.push({
        to: device.token,
        title: incident.severity === "high" ? "MAJOR ROAD INCIDENT" : incident.severity === "low" ? "MINOR ROAD INCIDENT" : "ROAD INCIDENT DETECTED",
        body: `${incident.roadName}, ${incident.city ?? "South Africa"} — ${incident.description}`.slice(0, 170),
        data: { incidentId: incident.id },
        sound: "default",
        channelId: "accidents"
      });
      pushDevices.push(device);
      notificationsQueued += 1;
    }
  }

  if (pushes.length) {
    const result = await sendPushMessages(env, pushes);
    const sentAt = new Date();
    for (const sent of result.sent) {
      const device = pushDevices.find((candidate) => candidate.token === sent.to);
      const incidentId = typeof sent.data?.incidentId === "string" ? sent.data.incidentId : null;
      if (device && incidentId) {
        await setClaimSent(env, incidentId, device.id, sentAt);
        await env.INCIDENTS.put(`alertState:${incidentId}:${device.id}`, "alerted", { expirationTtl: ALERT_TTL_SECONDS });
      }
    }
    await persistReceipts(env, result.tickets, devices, sentAt);
    for (const invalidToken of result.invalidTokens) {
      await env.DB.prepare("DELETE FROM devices WHERE token = ?").bind(invalidToken).run();
    }
  }

  const retainedPrevious = (previous?.incidents ?? []).filter((incident) => !currentById.has(incident.id) && !expiredIds.includes(incident.id));
  const snapshot: Snapshot = {
    incidents: [...incidents.map((incident) => ({ ...incident })), ...retainedPrevious],
    missingRuns,
    fetchedAt: now.toISOString(),
    runId
  };
  // Also keep the requested incident-level alertState key; per-device keys below it
  // remain authoritative because each recipient may have a different threshold.
  for (const incident of incidents) {
    const globalKey = `alertState:${incident.id}`;
    const globalValue = await env.INCIDENTS.get(globalKey);
    const globalState = globalValue === "below" || globalValue === "alerted" ? globalValue : null;
    const nextGlobal = incident.reportCount >= defaultValue ? "alerted" : (globalState ?? "below");
    await env.INCIDENTS.put(globalKey, nextGlobal, { expirationTtl: ALERT_TTL_SECONDS });
  }
  await env.INCIDENTS.put(SNAPSHOT_KEY, JSON.stringify(snapshot));
  await env.INCIDENTS.put("meta:lastRunAt", now.toISOString());
  await env.INCIDENTS.put("meta:lastRunId", runId);
  return { incidentCount: incidents.length, notificationsQueued, expiredCount: expiredIds.length };
}

export async function processPushReceipts(env: RuntimeEnv, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - 2 * 60_000).toISOString();
  const result = await env.DB.prepare("SELECT ticket_id, device_id FROM push_receipts WHERE created_at <= ? ORDER BY created_at LIMIT 1000")
    .bind(cutoff).all<{ ticket_id: string; device_id: string }>();
  const rows = result.results ?? [];
  for (let offset = 0; offset < rows.length; offset += 1000) {
    const batch = rows.slice(offset, offset + 1000);
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      let response: Response;
      try {
        response = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
          method: "POST", headers: { "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ ids: batch.map((row) => row.ticket_id) }), signal: controller.signal
        });
      } finally { clearTimeout(timer); }
      if (!response.ok) continue;
      const payload: unknown = await response.json();
      if (typeof payload !== "object" || payload === null || !("data" in payload)) continue;
      const data = (payload as { data?: Record<string, { status?: string; details?: { error?: string } }> }).data ?? {};
      for (const row of batch) {
        const receipt = data[row.ticket_id];
        if (receipt?.details?.error === "DeviceNotRegistered") {
          await env.DB.prepare("DELETE FROM devices WHERE id = ?").bind(row.device_id).run();
        }
        if (receipt) await env.DB.prepare("DELETE FROM push_receipts WHERE ticket_id = ?").bind(row.ticket_id).run();
      }
    } catch (error) {
      console.error(JSON.stringify({ event: "push_receipts_failed", message: error instanceof Error ? error.message : "unknown" }));
    }
  }
  // Alert claims are intentionally retained: the requirement is never to re-alert for the same incident ID.
  await env.DB.prepare("DELETE FROM push_receipts WHERE created_at < ?").bind(new Date(now.getTime() - 24 * 60 * 60_000).toISOString()).run();
}
