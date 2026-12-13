import { useEffect, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { getIncident } from "../../src/lib/api";
import type { Incident } from "../../src/types";

export default function IncidentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [incident, setIncident] = useState<Incident | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showRawSource, setShowRawSource] = useState(false);
  useEffect(() => { let active = true; if (id) void getIncident(id).then((value) => { if (active) setIncident(value); }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Incident unavailable."); }); return () => { active = false; }; }, [id]);
  if (!incident && !error) return <ActivityIndicator style={{ flex: 1 }} color="#C85D3F" />;
  if (!incident) return <View style={styles.screen}><Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable><Text>{error}</Text></View>;
  const navigate = () => Linking.openURL(`google.navigation:q=${incident.lat},${incident.lng}`).catch(() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${incident.lat},${incident.lng}`).catch(() => setError("Unable to open navigation.")));
  const call = () => Linking.openURL("tel:112").catch(() => setError("Unable to open the phone app."));
  return <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: 40 }}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Back to alerts</Text></Pressable>
    <Text style={styles.eyebrow}>POSSIBLE ACCIDENT</Text><Text style={styles.title}>{incident.roadName}</Text><Text style={styles.city}>{incident.city ?? "South Africa"}</Text>
    <View style={styles.metric}><Text style={styles.number}>{incident.reportCount}</Text><Text style={styles.metricLabel}>confirmations</Text></View>
    <Text style={styles.description}>{incident.description}</Text>
    <View style={styles.row}><Text style={styles.label}>Severity</Text><Text style={styles.value}>{incident.severity}</Text></View>
    <View style={styles.row}><Text style={styles.label}>Reported</Text><Text style={styles.value}>{new Date(incident.reportedAt).toLocaleString()}</Text></View>
    <View style={styles.row}><Text style={styles.label}>Latitude / longitude</Text><Text style={styles.value}>{incident.lat.toFixed(5)}, {incident.lng.toFixed(5)}</Text></View>
    <View style={styles.row}><Text style={styles.label}>Source</Text><Text style={styles.value}>{incident.source}</Text></View>
    <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => setShowRawSource((visible) => !visible)}><Text style={styles.secondaryText}>{showRawSource ? "Hide raw source" : "View raw source"}</Text></Pressable>
    {showRawSource && <View style={styles.row}><Text style={styles.label}>Source ID</Text><Text selectable style={styles.value}>{incident.id}</Text></View>}
    <Pressable accessibilityRole="button" style={styles.primary} onPress={() => void navigate()}><Text style={styles.primaryText}>Navigate</Text></Pressable>
    <Pressable accessibilityRole="button" style={styles.call} onPress={() => void call()}><Text style={styles.callText}>Call 112</Text></Pressable>
    {error && <Text style={styles.error}>{error}</Text>}
    <Text style={styles.note}>This information is not verified emergency information. If anyone is in danger, contact emergency services directly.</Text>
  </ScrollView>;
}
const styles = StyleSheet.create({ screen: { flex: 1, paddingTop: 58, paddingHorizontal: 22 }, back: { color: "#C85D3F", fontWeight: "700", marginBottom: 30 }, eyebrow: { color: "#C46B4C", fontSize: 10, fontWeight: "800", letterSpacing: 1.5 }, title: { color: "#282522", fontSize: 30, fontWeight: "800", marginTop: 8 }, city: { color: "#77716D", marginTop: 5 }, metric: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 26, backgroundColor: "#FFF0E8", padding: 18, borderRadius: 16 }, number: { color: "#C85D3F", fontSize: 34, fontWeight: "900" }, metricLabel: { color: "#8D5747" }, description: { color: "#4B4540", lineHeight: 22, marginVertical: 22 }, row: { flexDirection: "row", justifyContent: "space-between", gap: 14, borderBottomWidth: 1, borderColor: "#EEE4DC", paddingVertical: 13 }, label: { color: "#837A73", flex: 1 }, value: { color: "#302C29", fontWeight: "600", flex: 1, textAlign: "right" }, secondary: { marginTop: 22, padding: 13, borderRadius: 12, backgroundColor: "#F7EDE6", alignItems: "center" }, secondaryText: { color: "#9E4935", fontWeight: "700" }, primary: { marginTop: 14, padding: 16, borderRadius: 14, backgroundColor: "#C85D3F", alignItems: "center" }, primaryText: { color: "#FFFFFF", fontWeight: "800" }, call: { marginTop: 10, padding: 16, borderRadius: 14, backgroundColor: "#F7EDE6", alignItems: "center" }, callText: { color: "#9E4935", fontWeight: "800" }, note: { marginTop: 20, color: "#9A918A", fontSize: 11, lineHeight: 17 }, error: { color: "#B93832", marginTop: 12 } });
