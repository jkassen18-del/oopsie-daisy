import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Incident } from "../types";

function timeAgo(value: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr ago`;
}

export function IncidentCard({ incident, onPress }: { incident: Incident; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${incident.roadName}, ${incident.city ?? "South Africa"}, ${incident.reportCount} confirmations`} onPress={onPress} style={styles.card}>
      <View style={styles.top}>
        <View style={styles.copy}>
          <Text style={styles.road}>{incident.roadName}</Text>
          <Text style={styles.city}>{incident.city ?? "South Africa"}</Text>
        </View>
        <View style={styles.count}><Text style={styles.countValue}>{incident.reportCount}</Text><Text style={styles.countLabel}>confirmations</Text></View>
      </View>
      <View style={styles.bottom}><Text style={styles.time}>{timeAgo(incident.reportedAt)}</Text><Text style={styles.severity}>{incident.severity.toUpperCase()}</Text></View>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: { backgroundColor: "#FFFFFF", borderRadius: 18, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: "#E7EAF0" },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, copy: { flex: 1, paddingRight: 12 },
  road: { fontSize: 16, fontWeight: "700", color: "#14264B" }, city: { marginTop: 4, fontSize: 13, color: "#66718A" },
  count: { minWidth: 82, backgroundColor: "#FFF2C6", borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, alignItems: "center" },
  countValue: { color: "#14264B", fontSize: 20, fontWeight: "800" }, countLabel: { color: "#62572F", fontSize: 10 },
  bottom: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 }, time: { fontSize: 12, color: "#7D879A" }, severity: { fontSize: 10, color: "#66718A", fontWeight: "700", letterSpacing: 0.7 }
});
