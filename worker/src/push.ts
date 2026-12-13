import type { RuntimeEnv } from "./types";
import { fetchWithTimeout } from "./http";

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data: { incidentId: string };
  sound: "default";
  channelId: "accidents";
}
export interface PushResult {
  sent: PushMessage[];
  tickets: Array<{ id: string; to: string }>;
  invalidTokens: string[];
}
interface ExpoTicket { status?: string; id?: string; message?: string; details?: { error?: string }; }

export async function sendPushMessages(_env: RuntimeEnv, messages: PushMessage[]): Promise<PushResult> {
  const result: PushResult = { sent: [], tickets: [], invalidTokens: [] };
  for (let offset = 0; offset < messages.length; offset += 100) {
    const batch = messages.slice(offset, offset + 100);
    try {
      const response = await fetchWithTimeout("https://exp.host/--/api/v2/push/send", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", "accept-encoding": "gzip, deflate" },
        body: JSON.stringify(batch)
      }, 12_000);
      if (!response.ok) throw new Error(`Expo Push returned ${response.status}`);
      const payload: unknown = await response.json();
      if (typeof payload !== "object" || payload === null || !("data" in payload)) throw new Error("Expo Push response was malformed");
      const rawTickets = (payload as { data: ExpoTicket | ExpoTicket[] }).data;
      const tickets = Array.isArray(rawTickets) ? rawTickets : [rawTickets];
      tickets.forEach((ticket, index) => {
        const message = batch[index];
        if (!message) return;
        if (ticket.details?.error === "DeviceNotRegistered") result.invalidTokens.push(message.to);
        else if (ticket.status === "ok" && ticket.id) {
          result.sent.push(message);
          result.tickets.push({ id: ticket.id, to: message.to });
        }
      });
    } catch (error) {
      console.error(JSON.stringify({ event: "expo_push_batch_failed", batchSize: batch.length, message: error instanceof Error ? error.message : "unknown" }));
    }
  }
  return result;
}
