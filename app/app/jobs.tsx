import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { getAttendanceHistory, type AttendanceRecord, type AttendanceStatus } from "../src/lib/storage";
import { brand, color, radius, space, type } from "../src/theme";

export default function JobsScreen() {
  const router = useRouter();
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | "all">("all");
  const [dateFilter, setDateFilter] = useState<"all" | "today" | "7d">("all");

  useEffect(() => {
    let active = true;
    void getAttendanceHistory()
      .then((value) => { if (active) setRecords(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Unable to load job history."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const completedCount = records.filter((record) => record.status === "completed").length;
  const activeCount = records.filter((record) => record.status === "en_route" || record.status === "arrived").length;
  const notAttendedCount = records.filter((record) => record.status === "not_attended").length;

  const filteredRecords = records.filter((record) => {
    const statusMatch = statusFilter === "all" || record.status === statusFilter;
    const timestamp = Date.parse(record.completedAt ?? record.notAttendedAt ?? record.arrivedAt ?? record.enRouteAt ?? "");
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dateMatch = dateFilter === "all" || (dateFilter === "today" ? timestamp >= startOfToday : timestamp >= now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return statusMatch && dateMatch;
  });

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to alerts" onPress={() => router.back()} style={styles.backButton}><Text style={styles.back}>‹</Text></Pressable>
          <Text style={styles.topbarTitle}>Job history</Text>
          <View style={styles.topbarSpacer} />
        </View>
        <Text style={styles.kicker}>TOW-TRUCK ATTENDANCE</Text>
        <Text style={styles.title}>Your jobs.</Text>
        <Text style={styles.caption}>Incidents you marked as attended or completed.</Text>
        <View style={styles.summary}>
          <Text style={styles.summaryNumber}>{records.length}</Text>
          <View><Text style={styles.summaryTitle}>Recorded jobs</Text><Text style={styles.summaryCaption}>Saved on this device</Text></View>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.stat}><Text style={styles.statNumber}>{activeCount}</Text><Text style={styles.statLabel}>In progress</Text></View>
          <View style={styles.stat}><Text style={styles.statNumber}>{completedCount}</Text><Text style={styles.statLabel}>Completed</Text></View>
          <View style={styles.stat}><Text style={styles.statNumber}>{notAttendedCount}</Text><Text style={styles.statLabel}>Not attended</Text></View>
        </View>
        <Text style={styles.filterTitle}>STATUS</Text>
        <View style={styles.filterRow}>
          {(["all", "en_route", "arrived", "completed", "not_attended"] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: statusFilter === value }} onPress={() => setStatusFilter(value)} style={[styles.filterChip, statusFilter === value && styles.filterChipActive]}><Text style={[styles.filterText, statusFilter === value && styles.filterTextActive]}>{value === "all" ? "All" : value.replace(/_/g, " ")}</Text></Pressable>)}
        </View>
        <Text style={styles.filterTitle}>DATE</Text>
        <View style={styles.filterRow}>
          {(["all", "today", "7d"] as const).map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: dateFilter === value }} onPress={() => setDateFilter(value)} style={[styles.filterChip, dateFilter === value && styles.filterChipActive]}><Text style={[styles.filterText, dateFilter === value && styles.filterTextActive]}>{value === "all" ? "All time" : value === "today" ? "Today" : "Last 7 days"}</Text></Pressable>)}
        </View>
        <Text style={styles.resultCount}>{filteredRecords.length} matching jobs</Text>
        {loading ? <View style={styles.state}><ActivityIndicator color={brand.navy} /></View> : error ? (
          <View style={styles.state}><Text style={styles.stateTitle}>History unavailable</Text><Text style={styles.stateCaption}>{error}</Text></View>
        ) : filteredRecords.length ? filteredRecords.map((record) => {
          return (
            <Pressable key={record.incidentId} accessibilityRole="button" accessibilityLabel={`Open original incident ${record.incident.roadName}`} onPress={() => router.push({ pathname: "/incident/[id]", params: { id: record.incidentId } })} style={styles.job}>
              <View style={styles.jobTop}>
                <View style={styles.jobCopy}>
                  <Text style={styles.jobType}>{record.incident.severity === "high" ? "MAJOR" : record.incident.severity === "low" || record.incident.severity === "medium" ? "MINOR" : "UNKNOWN"} · {record.incident.type.replace(/_/g, " ").toUpperCase()}</Text>
                  <Text style={styles.road}>{record.incident.roadName}</Text>
                  <Text style={styles.city}>{record.incident.city ?? "Gauteng"} · {record.incident.sourceLabel ?? record.incident.source}</Text>
                </View>
                <View style={[styles.status, record.status === "completed" ? styles.completed : record.status === "not_attended" ? styles.notAttended : styles.attended]}>
                  <Text style={styles.statusText}>{record.status.replace(/_/g, " ").toUpperCase()}</Text>
                </View>
              </View>
              {record.enRouteAt && <Text style={styles.time}>En route · {new Date(record.enRouteAt).toLocaleString()}</Text>}
              {record.arrivedAt && <Text style={styles.time}>Arrived · {new Date(record.arrivedAt).toLocaleString()}</Text>}
              {record.completedAt && <Text style={styles.time}>Completed · {new Date(record.completedAt).toLocaleString()}</Text>}
              {record.notAttendedAt && <Text style={styles.time}>Not attended · {new Date(record.notAttendedAt).toLocaleString()}</Text>}
              {record.notes ? <Text style={styles.description}>Notes: {record.notes}</Text> : null}
              <Text style={styles.description} numberOfLines={2}>{record.incident.description}</Text>
            </Pressable>
          );
        } ) : (
          <View style={styles.state}>
            <Text style={styles.stateTitle}>{records.length ? "No matching jobs" : "No jobs recorded yet"}</Text>
            <Text style={styles.stateCaption}>{records.length ? "Change the status or date filters to see other jobs." : "Open an incident, mark it en route, then record arrival and completion."}</Text>
            <Pressable accessibilityRole="button" style={styles.action} onPress={() => router.replace("/")}><Text style={styles.actionText}>View incidents</Text></Pressable>
          </View>
        )}
        <Text style={styles.disclaimer}>Prototype history is stored locally on this phone. It does not sync between devices.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { paddingTop: 54, paddingHorizontal: space.xl, paddingBottom: 40 },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 26 },
  backButton: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", justifyContent: "center" },
  back: { color: color.text, fontSize: 26, lineHeight: 29 },
  topbarTitle: { color: color.text, fontSize: type.subheadline, fontWeight: "700" },
  topbarSpacer: { width: 40 },
  kicker: { color: color.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: color.text, fontSize: 32, lineHeight: 38, fontWeight: "800", letterSpacing: -0.8, marginTop: 7 },
  caption: { color: color.textSecondary, fontSize: type.footnote, lineHeight: 20, marginTop: 5 },
  summary: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, padding: space.lg, marginVertical: 22 },
  summaryNumber: { color: brand.navy, fontSize: 34, fontWeight: "900" },
  summaryTitle: { color: color.text, fontSize: type.subheadline, fontWeight: "800" },
  summaryCaption: { color: color.textMuted, fontSize: type.caption, marginTop: 3 },
  filterTitle: { color: color.textMuted, fontSize: 9, fontWeight: "900", letterSpacing: 1, marginBottom: 7, marginTop: 8 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 9 },
  filterChip: { borderWidth: 1, borderColor: color.border, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 7 },
  filterChipActive: { backgroundColor: brand.navy, borderColor: brand.navy },
  filterText: { color: color.textSecondary, fontSize: 10, fontWeight: "700", textTransform: "capitalize" },
  filterTextActive: { color: color.inverse },
  resultCount: { color: color.textMuted, fontSize: 10, marginBottom: 9 },
  statsRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  stat: { flex: 1, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, padding: 10 },
  statNumber: { color: brand.navy, fontSize: 20, fontWeight: "900" },
  statLabel: { color: color.textMuted, fontSize: 9, marginTop: 3 },
  job: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md },
  jobTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
  jobCopy: { flex: 1 },
  jobType: { color: color.textMuted, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  road: { color: brand.navy, fontSize: 17, fontWeight: "800", marginTop: 8 },
  city: { color: color.textSecondary, fontSize: type.caption, marginTop: 4 },
  status: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: radius.pill },
  attended: { backgroundColor: color.warningSubtle },
  completed: { backgroundColor: color.successSubtle },
  notAttended: { backgroundColor: color.surfaceSubtle },
  statusText: { color: color.text, fontSize: 8, fontWeight: "900", letterSpacing: 0.5 },
  time: { color: color.textMuted, fontSize: 10, marginTop: 12 },
  description: { color: color.textSecondary, fontSize: type.caption, lineHeight: 18, marginTop: 8 },
  state: { minHeight: 170, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.lg, justifyContent: "center", alignItems: "center", padding: space.xl },
  stateTitle: { color: color.text, fontSize: 17, fontWeight: "800", textAlign: "center" },
  stateCaption: { color: color.textSecondary, fontSize: type.footnote, lineHeight: 19, textAlign: "center", marginTop: 8 },
  action: { backgroundColor: brand.navy, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 11, marginTop: 16 },
  actionText: { color: color.inverse, fontSize: type.footnote, fontWeight: "800" },
  disclaimer: { color: color.textMuted, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 18 }
});
