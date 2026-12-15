import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Incident } from "../types";
import { brand, color, radius, space, type } from "../theme";

function timeAgo(value: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr ago`;
}

function severityColor(severity: string): string {
  if (severity.toLowerCase() === "high") return color.danger;
  if (severity.toLowerCase() === "medium") return color.warning;
  if (severity.toLowerCase() === "low") return color.success;
  return color.textMuted;
}

export function IncidentCard({ incident, onPress }: { incident: Incident; onPress: () => void }) {
  const severity = severityColor(incident.severity);
  const severityLabel = incident.severity === "high" ? "MAJOR" : incident.severity === "low" || incident.severity === "medium" ? "MINOR" : "UNKNOWN";
  const typeLabel = incident.type.replace(/_/g, " ").toUpperCase();
  const sourceCount = incident.sourceRefs?.length ?? 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${severityLabel} ${typeLabel}, ${incident.roadName}, ${incident.sourceLabel ?? incident.source}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.top}>
        <View style={styles.copy}>
          <View style={styles.locationLine}>
            <View style={[styles.severityDot, { backgroundColor: severity }]} />
            <Text style={styles.eyebrow}>{severityLabel} · {typeLabel}</Text>
          </View>
          <Text style={styles.road}>{incident.roadName}</Text>
          <Text style={styles.city}>{incident.city ?? "South Africa"} · {incident.sourceLabel ?? incident.source}</Text>
        </View>
        <View style={styles.count}>
          <Text style={styles.countValue}>{incident.source === "waze_apify" ? incident.reportCount : sourceCount}</Text>
          <Text style={styles.countLabel}>{incident.source === "waze_apify" ? "confirmations" : "sources"}</Text>
        </View>
      </View>
      <View style={styles.bottom}>
        <Text style={styles.time}>{timeAgo(incident.reportedAt)}</Text>
        <View style={styles.openRow}><Text style={styles.openText}>View details</Text><Text style={styles.chevron}>›</Text></View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg, marginBottom: space.md, borderWidth: 1, borderColor: color.border },
  pressed: { backgroundColor: color.surfaceSubtle, opacity: 0.88 },
  top: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  copy: { flex: 1, paddingRight: 12 },
  locationLine: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 8 },
  severityDot: { width: 7, height: 7, borderRadius: 4 },
  eyebrow: { color: color.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  road: { fontSize: 16, lineHeight: 21, fontWeight: "700", color: brand.navy },
  city: { marginTop: 4, fontSize: 13, color: color.textSecondary },
  count: { minWidth: 84, backgroundColor: color.surfaceSubtle, borderRadius: radius.md, paddingVertical: 9, paddingHorizontal: 10, alignItems: "center", borderWidth: 1, borderColor: color.border },
  countValue: { color: brand.navy, fontSize: 21, fontWeight: "800" },
  countLabel: { color: color.textMuted, fontSize: 9, marginTop: 1 },
  bottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: color.border, marginTop: 15, paddingTop: 11 },
  time: { fontSize: type.caption, color: color.textMuted },
  openRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  openText: { fontSize: type.caption, color: color.text, fontWeight: "700" },
  chevron: { fontSize: 19, color: color.textSecondary, lineHeight: 20 },
});
