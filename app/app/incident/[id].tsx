import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getIncident } from "../../src/lib/api";
import { getCachedIncident, getAttendanceRecord, markIncidentEnRoute, markIncidentArrived, markIncidentCompleted, markIncidentNotAttended, updateAttendanceNotes, type AttendanceRecord } from "../../src/lib/storage";
import type { Incident } from "../../src/types";
import { brand, color, radius, space, type } from "../../src/theme";

export default function IncidentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showRawSource, setShowRawSource] = useState(false);

  useEffect(() => {
    let active = true;
    if (id) void getIncident(id)
      .then((value) => { if (active) { setIncident(value); void getAttendanceRecord(value.id).then((record) => { if (active) { setAttendance(record); setNotes(record?.notes ?? ""); } }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load job status."); }); } })
      .catch(async (e: unknown) => {
        const cached = await getCachedIncident(id).catch(() => null);
        const record = await getAttendanceRecord(id).catch(() => null);
        const fallback = cached ?? record?.incident ?? null;
        if (active && fallback) {
          setIncident(fallback);
          setAttendance(record);
          setNotes(record?.notes ?? "");
          setError("Offline snapshot · this incident may no longer be current.");
        } else if (active) setError(e instanceof Error ? e.message : "Incident unavailable.");
      });
    return () => { active = false; };
  }, [id]);

  if (!incident && !error) return <View style={styles.loading}><ActivityIndicator color={brand.navy} /></View>;
  if (!incident) return <View style={styles.screen}><Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable><Text style={styles.error}>{error}</Text></View>;

  const destination = incident.lat !== null && incident.lng !== null ? `${incident.lat},${incident.lng}` : `${incident.roadName}, ${incident.city ?? "Gauteng"}`;
  const navigate = () => Linking.openURL(`google.navigation:q=${encodeURIComponent(destination)}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination)}`).catch(() => setError("Unable to open navigation.")));
  const call = () => Linking.openURL("tel:112").catch(() => setError("Unable to open the phone app."));
  const markEnRoute = async () => {
    try { setAttendance(await markIncidentEnRoute(incident)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to start this job."); }
  };
  const markArrived = async () => {
    try { setAttendance(await markIncidentArrived(incident.id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to save arrival."); }
  };
  const markCompleted = async () => {
    try { setAttendance(await markIncidentCompleted(incident.id)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to complete this job."); }
  };
  const markNotAttended = async () => {
    try { setAttendance(await markIncidentNotAttended(incident)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to save job status."); }
  };
  const saveNotes = async () => {
    try { setAttendance(await updateAttendanceNotes(incident.id, notes)); }
    catch (e) { setError(e instanceof Error ? e.message : "Unable to save job notes."); }
  };
  const severityColor = incident.severity === "high" ? color.danger : incident.severity === "medium" ? "#A66A12" : incident.severity === "low" ? color.success : color.textMuted;
  const jobStatus = attendance?.status === "en_route" ? "EN ROUTE" : attendance?.status === "arrived" ? "ARRIVED" : attendance?.status === "completed" ? "JOB COMPLETED" : attendance?.status === "not_attended" ? "NOT ATTENDED" : "NOT STARTED";

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.topbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to alerts" onPress={() => router.back()} style={styles.backButton}><Text style={styles.back}>‹</Text></Pressable>
        <Text style={styles.topbarTitle}>Incident details</Text>
        <View style={styles.topbarSpacer} />
      </View>

      <View style={styles.heading}>
        <View style={styles.eyebrowRow}><View style={[styles.severityDot, { backgroundColor: severityColor }]} /><Text style={styles.eyebrow}>{incident.severity === "high" ? "MAJOR" : incident.severity === "low" || incident.severity === "medium" ? "MINOR" : "UNKNOWN"} · {incident.type.replace(/_/g, " ").toUpperCase()}</Text></View>
        <Text style={styles.title}>{incident.roadName}</Text>
        <Text style={styles.city}>{incident.city ?? "South Africa"}</Text>
      </View>

      <View style={styles.confirmationPanel}>
        <View><Text style={styles.confirmationLabel}>{incident.source === "waze_apify" ? "COMMUNITY CONFIRMATIONS" : "SOURCE REPORTS"}</Text><Text style={styles.number}>{incident.source === "waze_apify" ? incident.reportCount : (incident.sourceRefs?.length ?? 1)}</Text></View>
        <View style={styles.confirmationSide}><Text style={styles.confirmationSideTitle}>Confirmation proxy</Text><Text style={styles.confirmationSideText}>Not a count of independent witnesses.</Text></View>
      </View>

      <Text style={styles.description}>{incident.description}</Text>

      <View style={styles.attendancePanel}>
        <View style={styles.attendanceHeader}><View><Text style={styles.confirmationLabel}>TOW-TRUCK JOB</Text><Text style={styles.attendanceStatus}>{jobStatus}</Text></View><Pressable accessibilityRole="button" onPress={() => router.push("/jobs")}><Text style={styles.sourceToggleText}>Job history ↗</Text></Pressable></View>
        {attendance?.enRouteAt && <Text style={styles.attendanceTime}>En route · {new Date(attendance.enRouteAt).toLocaleString()}</Text>}
        {attendance?.arrivedAt && <Text style={styles.attendanceTime}>Arrived · {new Date(attendance.arrivedAt).toLocaleString()}</Text>}
        {attendance?.completedAt && <Text style={styles.attendanceTime}>Completed · {new Date(attendance.completedAt).toLocaleString()}</Text>}
        {attendance?.notAttendedAt && <Text style={styles.attendanceTime}>Not attended · {new Date(attendance.notAttendedAt).toLocaleString()}</Text>}
        <View style={styles.attendanceActions}>
          {(!attendance || attendance.status === "not_attended") && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.attendanceButton, pressed && styles.pressed]} onPress={() => void markEnRoute()}><Text style={styles.attendanceButtonText}>{attendance ? "En route again" : "En route"}</Text></Pressable>}
          {attendance?.status === "en_route" && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.attendanceButton, pressed && styles.pressed]} onPress={() => void markArrived()}><Text style={styles.attendanceButtonText}>Arrived</Text></Pressable>}
          {attendance?.status === "arrived" && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.attendanceButton, pressed && styles.pressed]} onPress={() => void markCompleted()}><Text style={styles.attendanceButtonText}>Job completed</Text></Pressable>}
          {attendance && attendance.status !== "completed" && attendance.status !== "not_attended" && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.attendanceSecondary, pressed && styles.pressed]} onPress={() => void markNotAttended()}><Text style={styles.attendanceSecondaryText}>Not attended</Text></Pressable>}
        </View>
        {attendance && <><Text style={styles.notesLabel}>JOB NOTES</Text><TextInput value={notes} onChangeText={setNotes} multiline maxLength={1000} placeholder="Optional notes about the recovery…" placeholderTextColor={color.textMuted} style={styles.notesInput} /><Pressable accessibilityRole="button" style={styles.saveNotes} onPress={() => void saveNotes()}><Text style={styles.saveNotesText}>Save notes</Text></Pressable></>}
        <Text style={styles.attendanceFoot}>Attendance and notes are saved on this device for the prototype.</Text>
      </View>

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Incident information</Text></View>
      <View style={styles.infoPanel}>
        <InfoRow label="Severity" value={incident.severity === "high" ? "MAJOR" : incident.severity === "low" || incident.severity === "medium" ? "MINOR" : "UNKNOWN"} />
        <InfoRow label="Reported" value={new Date(incident.reportedAt).toLocaleString()} />
        <InfoRow label="Location coordinates" value={incident.lat !== null && incident.lng !== null ? `${incident.lat.toFixed(5)}, ${incident.lng.toFixed(5)}` : "Not supplied by source"} />
        <InfoRow label="Source" value={incident.sourceLabel ?? incident.source} />
        <InfoRow label="Severity reason" value={incident.severityReason ?? "No classification reason supplied."} />
        <InfoRow label="Source confidence" value={incident.sourceConfidence ?? "Unverified"} />
        <InfoRow label="First seen" value={incident.firstSeenAt ? new Date(incident.firstSeenAt).toLocaleString() : "Not recorded"} />
        <InfoRow label="Last seen" value={incident.lastSeenAt ? new Date(incident.lastSeenAt).toLocaleString() : "Not recorded"} />
      </View>

      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={() => void navigate()}><Text style={styles.primaryText}>Open navigation</Text><Text style={styles.actionArrow}>↗</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.call} onPress={() => void call()}><Text style={styles.callText}>Call 112</Text></Pressable>
      {incident.sourceUrl && <Pressable accessibilityRole="link" style={styles.sourceToggle} onPress={() => void Linking.openURL(incident.sourceUrl!).catch(() => setError("Unable to open source page."))}><Text style={styles.sourceToggleText}>Open original source</Text><Text style={styles.sourceChevron}>↗</Text></Pressable> }

      <Pressable accessibilityRole="button" style={styles.sourceToggle} onPress={() => setShowRawSource((visible) => !visible)}><Text style={styles.sourceToggleText}>{showRawSource ? "Hide source reference" : "View source reference"}</Text><Text style={styles.sourceChevron}>{showRawSource ? "−" : "+"}</Text></Pressable>
      {showRawSource && <View style={styles.sourcePanel}><Text style={styles.infoLabel}>SOURCE ID</Text><Text selectable style={styles.sourceValue}>{incident.id}</Text></View>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      <View style={styles.safetyPanel}>
        <Text style={styles.safetyTitle}>Please travel safely</Text>
        <Text style={styles.note}>This information is not verified emergency information. If anyone is in danger, contact emergency services directly. Never use the app while driving.</Text>
      </View>
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return <View style={styles.infoRow}><Text style={styles.infoLabel}>{label}</Text><Text style={styles.infoValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.canvas },
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { paddingTop: 54, paddingHorizontal: space.xl, paddingBottom: 42 },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 31 },
  backButton: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", justifyContent: "center" },
  back: { color: color.text, fontSize: 26, lineHeight: 29 },
  topbarTitle: { color: color.text, fontSize: type.subheadline, fontWeight: "700" },
  topbarSpacer: { width: 40 },
  heading: { marginBottom: 22 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  severityDot: { width: 8, height: 8, borderRadius: 4 },
  eyebrow: { color: color.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1.3 },
  title: { color: color.text, fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -0.9, marginTop: 9 },
  city: { color: color.textSecondary, fontSize: type.body, marginTop: 5 },
  confirmationPanel: { flexDirection: "row", alignItems: "center", backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.lg },
  confirmationLabel: { color: color.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  number: { color: brand.navy, fontSize: 38, lineHeight: 46, fontWeight: "800", marginTop: 4 },
  confirmationSide: { flex: 1, marginLeft: 18, borderLeftWidth: 1, borderLeftColor: color.border, paddingLeft: 15 },
  confirmationSideTitle: { color: color.text, fontSize: type.footnote, fontWeight: "700" },
  confirmationSideText: { color: color.textMuted, fontSize: 10, lineHeight: 15, marginTop: 5 },
  attendancePanel: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, padding: space.lg, marginBottom: 22 },
  attendanceHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  attendanceStatus: { color: brand.navy, fontSize: 18, fontWeight: "900", marginTop: 5 },
  attendanceTime: { color: color.textSecondary, fontSize: type.caption, marginTop: 8 },
  attendanceActions: { flexDirection: "row", gap: 8, marginTop: 14 },
  attendanceButton: { flex: 1, backgroundColor: brand.navy, borderRadius: radius.md, paddingVertical: 12, alignItems: "center" },
  attendanceDisabled: { opacity: 0.42 },
  attendanceButtonText: { color: color.inverse, fontSize: type.caption, fontWeight: "800" },
  attendanceSecondary: { borderWidth: 1, borderColor: color.border, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 12, alignItems: "center" },
  attendanceSecondaryText: { color: color.textSecondary, fontSize: type.caption, fontWeight: "800" },
  notesLabel: { color: color.textMuted, fontSize: 9, fontWeight: "900", letterSpacing: 1, marginTop: 16, marginBottom: 7 },
  notesInput: { minHeight: 68, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, padding: 10, color: color.text, fontSize: type.footnote, textAlignVertical: "top" },
  saveNotes: { alignSelf: "flex-end", paddingHorizontal: 12, paddingVertical: 8, marginTop: 7 },
  saveNotesText: { color: brand.navy, fontSize: type.caption, fontWeight: "800" },
  attendanceFoot: { color: color.textMuted, fontSize: 10, marginTop: 10 },
  description: { color: color.textSecondary, fontSize: type.body, lineHeight: 24, marginVertical: 22 },
  sectionHeader: { marginBottom: 11 },
  sectionTitle: { color: color.text, fontSize: 17, fontWeight: "800" },
  infoPanel: { backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, paddingHorizontal: 15, marginBottom: 18 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", gap: 12, borderBottomWidth: 1, borderColor: color.border, paddingVertical: 14 },
  infoLabel: { color: color.textMuted, fontSize: type.caption, flex: 1 },
  infoValue: { color: color.text, fontSize: type.caption, fontWeight: "600", flex: 1, textAlign: "right" },
  primary: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: brand.navy, padding: 16, borderRadius: radius.md, marginTop: 2 },
  pressed: { opacity: 0.82 },
  primaryText: { color: color.inverse, fontWeight: "800", fontSize: type.subheadline },
  actionArrow: { color: color.inverse, fontSize: 17 },
  call: { padding: 15, borderRadius: radius.md, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", marginTop: 10 },
  callText: { color: color.danger, fontWeight: "800", fontSize: type.subheadline },
  sourceToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16, marginTop: 6 },
  sourceToggleText: { color: color.textSecondary, fontSize: type.footnote, fontWeight: "600" },
  sourceChevron: { color: color.textSecondary, fontSize: 18 },
  sourcePanel: { backgroundColor: color.surfaceSubtle, borderRadius: radius.md, padding: 14 },
  sourceValue: { color: color.text, fontSize: type.caption, marginTop: 6 },
  safetyPanel: { backgroundColor: color.warningSubtle, borderRadius: radius.md, padding: 15, marginTop: 20 },
  safetyTitle: { color: color.warning, fontSize: type.footnote, fontWeight: "800", marginBottom: 6 },
  note: { color: "#62572F", fontSize: 11, lineHeight: 17 },
  error: { color: color.danger, marginTop: 12, fontSize: type.footnote },
});
