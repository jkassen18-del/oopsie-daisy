import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Incident } from "../types";

const KEYS = {
  accepted: "oopsie.disclaimer.accepted.v1",
  threshold: "oopsie.threshold.override.v1",
  pushEnabled: "oopsie.push.enabled.v1"
} as const;

export async function hasAcceptedDisclaimer(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.accepted)) === "true";
}
export async function acceptDisclaimer(): Promise<void> {
  await AsyncStorage.setItem(KEYS.accepted, "true");
}
export async function getThresholdOverride(): Promise<number | null> {
  const value = await AsyncStorage.getItem(KEYS.threshold);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 20 ? parsed : null;
}
export async function setThresholdOverride(value: number | null): Promise<void> {
  if (value === null) await AsyncStorage.removeItem(KEYS.threshold);
  else await AsyncStorage.setItem(KEYS.threshold, String(Math.max(1, Math.min(20, Math.round(value)))));
}
export async function getPushEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.pushEnabled)) !== "false";
}
export async function setPushEnabled(value: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.pushEnabled, String(value));
}

const TOKEN_KEY = "oopsie.expo.push.token.v1";
export async function getRegisteredToken(): Promise<string | null> { return AsyncStorage.getItem(TOKEN_KEY); }
export async function setRegisteredToken(token: string): Promise<void> { await AsyncStorage.setItem(TOKEN_KEY, token); }
const MAP_CENTER_KEY = "oopsie.map.center.v1";
export async function getMapCenter(): Promise<[number, number] | null> {
  const raw = await AsyncStorage.getItem(MAP_CENTER_KEY);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number") return [value[0], value[1]];
  } catch { return null; }
  return null;
}
export async function setMapCenter(value: [number, number]): Promise<void> { await AsyncStorage.setItem(MAP_CENTER_KEY, JSON.stringify(value)); }

const INCIDENT_CACHE_KEY = "oopsie.incidents.snapshot.v1";
export async function getCachedIncidents(): Promise<{ incidents: Incident[]; fetchedAt: string | null } | null> {
  const raw = await AsyncStorage.getItem(INCIDENT_CACHE_KEY);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && "incidents" in value && Array.isArray((value as { incidents: unknown }).incidents)) {
      const data = value as { incidents: Incident[]; fetchedAt?: string | null };
      return { incidents: data.incidents, fetchedAt: data.fetchedAt ?? null };
    }
  } catch { return null; }
  return null;
}
export async function getCachedIncident(incidentId: string): Promise<Incident | null> {
  const cached = await getCachedIncidents();
  return cached?.incidents.find((incident) => incident.id === incidentId) ?? null;
}
export async function setCachedIncidents(incidents: Incident[], fetchedAt: string | null): Promise<void> {
  await AsyncStorage.setItem(INCIDENT_CACHE_KEY, JSON.stringify({ incidents, fetchedAt }));
}

export type AttendanceStatus = "en_route" | "arrived" | "completed" | "not_attended";
export interface AttendanceRecord {
  incidentId: string;
  incident: Incident;
  status: AttendanceStatus;
  enRouteAt: string | null;
  arrivedAt: string | null;
  completedAt: string | null;
  notAttendedAt: string | null;
  notes: string;
}
const ATTENDANCE_KEY = "oopsie.attendance.history.v1";
async function readAttendance(): Promise<AttendanceRecord[]> {
  const raw = await AsyncStorage.getItem(ATTENDANCE_KEY);
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry): AttendanceRecord[] => {
      if (typeof entry !== "object" || entry === null || !("incidentId" in entry) || !("incident" in entry)) return [];
      const legacy = entry as Partial<AttendanceRecord> & { attendedAt?: string | null };
      const enRouteAt = legacy.enRouteAt ?? legacy.attendedAt ?? null;
      const arrivedAt = legacy.arrivedAt ?? legacy.attendedAt ?? null;
      const completedAt = legacy.completedAt ?? null;
      const notAttendedAt = legacy.notAttendedAt ?? null;
      const status: AttendanceStatus = legacy.status ?? (completedAt ? "completed" : arrivedAt ? "arrived" : "en_route");
      return [{
        incidentId: legacy.incidentId as string,
        incident: legacy.incident as Incident,
        status,
        enRouteAt,
        arrivedAt,
        completedAt,
        notAttendedAt,
        notes: legacy.notes ?? ""
      }];
    });
  } catch { return []; }
}
async function writeAttendance(records: AttendanceRecord[]): Promise<void> {
  await AsyncStorage.setItem(ATTENDANCE_KEY, JSON.stringify(records));
}
export async function getAttendanceHistory(): Promise<AttendanceRecord[]> {
  return (await readAttendance()).sort((a, b) =>
    (b.completedAt ?? b.notAttendedAt ?? b.arrivedAt ?? b.enRouteAt ?? "")
      .localeCompare(a.completedAt ?? a.notAttendedAt ?? a.arrivedAt ?? a.enRouteAt ?? "")
  );
}
export async function getAttendanceRecord(incidentId: string): Promise<AttendanceRecord | null> {
  return (await readAttendance()).find((record) => record.incidentId === incidentId) ?? null;
}
export async function markIncidentEnRoute(incident: Incident): Promise<AttendanceRecord> {
  const records = await readAttendance();
  const existing = records.find((record) => record.incidentId === incident.id);
  if (existing && existing.status !== "not_attended") return existing;
  const updated: AttendanceRecord = {
    incidentId: incident.id,
    incident,
    status: "en_route",
    enRouteAt: new Date().toISOString(),
    arrivedAt: null,
    completedAt: null,
    notAttendedAt: null,
    notes: existing?.notes ?? ""
  };
  await writeAttendance(existing ? records.map((record) => record.incidentId === incident.id ? updated : record) : [updated, ...records]);
  return updated;
}
export async function markIncidentArrived(incidentId: string): Promise<AttendanceRecord> {
  const records = await readAttendance();
  const existing = records.find((record) => record.incidentId === incidentId);
  if (existing?.status === "arrived" || existing?.status === "completed") return existing;
  if (!existing || existing.status !== "en_route") throw new Error("Mark the job as en route before marking arrival.");
  const updated = { ...existing, status: "arrived" as const, arrivedAt: new Date().toISOString() };
  await writeAttendance(records.map((record) => record.incidentId === incidentId ? updated : record));
  return updated;
}
export async function markIncidentCompleted(incidentId: string): Promise<AttendanceRecord> {
  const records = await readAttendance();
  const existing = records.find((record) => record.incidentId === incidentId);
  if (existing?.status === "completed") return existing;
  if (!existing || existing.status !== "arrived") throw new Error("Mark the job as arrived before completing it.");
  const updated = { ...existing, status: "completed" as const, completedAt: new Date().toISOString() };
  await writeAttendance(records.map((record) => record.incidentId === incidentId ? updated : record));
  return updated;
}
export async function markIncidentNotAttended(incident: Incident): Promise<AttendanceRecord> {
  const records = await readAttendance();
  const existing = records.find((record) => record.incidentId === incident.id);
  if (existing?.status === "not_attended") return existing;
  if (existing?.status === "completed") throw new Error("A completed job cannot be marked as not attended.");
  const updated: AttendanceRecord = {
    incidentId: incident.id, incident, status: "not_attended",
    enRouteAt: existing?.enRouteAt ?? null, arrivedAt: existing?.arrivedAt ?? null,
    completedAt: null, notAttendedAt: new Date().toISOString(), notes: existing?.notes ?? ""
  };
  await writeAttendance(existing ? records.map((record) => record.incidentId === incident.id ? updated : record) : [updated, ...records]);
  return updated;
}
export async function updateAttendanceNotes(incidentId: string, notes: string): Promise<AttendanceRecord> {
  const records = await readAttendance();
  const existing = records.find((record) => record.incidentId === incidentId);
  if (!existing) throw new Error("Start a job before adding notes.");
  const updated = { ...existing, notes: notes.slice(0, 1000) };
  await writeAttendance(records.map((record) => record.incidentId === incidentId ? updated : record));
  return updated;
}
