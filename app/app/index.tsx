import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { IncidentCard } from "../src/components/IncidentCard";
import { BrandLogo } from "../src/components/BrandLogo";
import { getHealth, getIncidents } from "../src/lib/api";
import { getThresholdOverride } from "../src/lib/storage";
import type { Incident } from "../src/types";

export default function AlertsScreen() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [threshold, setThreshold] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [health, override] = await Promise.all([getHealth(), getThresholdOverride()]);
      const resolved = override ?? health.thresholdDefault;
      setThreshold(resolved);
      const result = await getIncidents(resolved);
      setIncidents(result.incidents);
      setStale(result.stale);
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load alerts."); }
    finally { setLoading(false); setRefreshing(false); }
  }, []);
  useEffect(() => {
    void load();
    const interval = setInterval(() => { void load(); }, 120_000);
    return () => clearInterval(interval);
  }, [load]);
  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.brandRow}><BrandLogo size={82} /><View style={styles.brandCopy}><Text style={styles.eyebrow}>SOUTH AFRICA · ROAD ALERTS</Text><Text style={styles.title}>A little heads-up.</Text><Text style={styles.subtitle}>{threshold}+ confirmations</Text></View></View>
        <Pressable accessibilityRole="button" style={styles.settings} onPress={() => router.push("/settings")}><Text style={styles.settingsText}>Settings</Text></Pressable>
      </View>
      <View style={styles.tabs}><Text style={styles.activeTab}>Alerts</Text><Pressable accessibilityRole="button" onPress={() => router.push("/map")}><Text style={styles.tab}>Map</Text></Pressable></View>
      {stale && <Text style={styles.stale}>Showing the last successful feed. Updates are delayed.</Text>}
      {loading ? <ActivityIndicator style={{ marginTop: 48 }} color="#14264B" /> : error ? <View style={styles.empty}><Text style={styles.emptyTitle}>Can't reach the alert service</Text><Text style={styles.emptyText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }}><Text style={styles.retry}>Try again</Text></Pressable></View> : (
        <ScrollView contentContainerStyle={styles.list} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor="#14264B" />}>
          {incidents.length ? incidents.map((incident) => <IncidentCard key={incident.id} incident={incident} onPress={() => router.push({ pathname: "/incident/[id]", params: { id: incident.id } })} />) : <View style={styles.empty}><Text style={styles.emptyTitle}>All clear for now</Text><Text style={styles.emptyText}>No accidents currently meet your confirmation threshold.</Text></View>}
          <Text style={styles.disclaimer}>Information is indicative only. Not an emergency service.</Text>
        </ScrollView>
      )}
    </View>
  );
}
const styles = StyleSheet.create({ screen: { flex: 1, paddingTop: 58, paddingHorizontal: 20 }, header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 22 }, brandRow: { flexDirection: "row", alignItems: "center", flex: 1, gap: 10 }, brandCopy: { flex: 1 }, eyebrow: { color: "#C58A00", fontSize: 10, letterSpacing: 1.5, fontWeight: "800" }, title: { color: "#14264B", fontSize: 29, fontWeight: "800", marginTop: 5 }, subtitle: { color: "#66718A", marginTop: 4 }, settings: { paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: "#FFF1C2" }, settingsText: { color: "#14264B", fontWeight: "700" }, tabs: { flexDirection: "row", gap: 24, paddingBottom: 13, borderBottomWidth: 1, borderColor: "#E7EAF0", marginBottom: 16 }, activeTab: { fontWeight: "800", color: "#14264B", fontSize: 15 }, tab: { color: "#66718A", fontSize: 15 }, list: { paddingBottom: 32 }, stale: { color: "#795B00", backgroundColor: "#FFF2C6", padding: 10, borderRadius: 10, marginBottom: 12, fontSize: 12 }, empty: { alignItems: "center", paddingHorizontal: 24, paddingVertical: 48 }, emptyTitle: { fontSize: 18, color: "#14264B", fontWeight: "800" }, emptyText: { marginTop: 8, color: "#66718A", textAlign: "center", lineHeight: 20 }, retry: { color: "#14264B", marginTop: 18, fontWeight: "700" }, disclaimer: { textAlign: "center", color: "#7D879A", fontSize: 11, marginTop: 14 }
});
