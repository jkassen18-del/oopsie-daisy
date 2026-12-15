import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { IncidentMap } from "../src/components/IncidentMap";
import { getHealth, getIncidents } from "../src/lib/api";
import type { Incident } from "../src/types";
import { getMapCenter, getThresholdOverride } from "../src/lib/storage";
import { brand, color, radius, space, type } from "../src/theme";

export default function MapScreen() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [userCenter, setUserCenter] = useState<[number, number] | null>(null);
  const mappedCount = incidents.filter((incident) => typeof incident.lat === "number" && typeof incident.lng === "number").length;

  useEffect(() => {
    let active = true;
    void Promise.all([getHealth(), getThresholdOverride(), getMapCenter()])
      .then(([health, override, center]) => getIncidents(override ?? health.thresholdDefault).then((data) => ({ data, center })))
      .then(({ data, center }) => {
        if (active) { setIncidents(data.incidents); setUserCenter(center); }
      })
      .catch((error: unknown) => console.warn("Map feed unavailable", error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.topline}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to alerts" onPress={() => router.back()} style={styles.backButton}><Text style={styles.back}>‹</Text></Pressable>
          <Text style={styles.toplineTitle}>Live map</Text>
          <View style={styles.toplineSpacer} />
        </View>
        <Text style={styles.kicker}>SOUTH AFRICA · INCIDENT MAP</Text>
        <Text style={styles.title}>Road activity.</Text>
        <Text style={styles.caption}>Only source-provided coordinates appear as pins. Text-only reports remain in Alerts.</Text>
        <View style={styles.metaRow}><View style={styles.dot} /><Text style={styles.metaText}>{mappedCount} map pins · {incidents.length} reports</Text><Text style={styles.attribution}>© OpenStreetMap</Text></View>
      </View>
      {loading ? <View style={styles.loading}><ActivityIndicator color={brand.navy} /><Text style={styles.loadingText}>Loading incident map…</Text></View> : <IncidentMap incidents={incidents} userCenter={userCenter} onSelect={(id) => router.push({ pathname: "/incident/[id]", params: { id } })} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas, paddingTop: 52, paddingHorizontal: space.lg, paddingBottom: space.lg },
  header: { marginBottom: 16 },
  topline: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 23 },
  backButton: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", justifyContent: "center" },
  back: { color: color.text, fontSize: 26, lineHeight: 29 },
  toplineTitle: { color: color.text, fontSize: type.subheadline, fontWeight: "700" },
  toplineSpacer: { width: 40 },
  kicker: { color: color.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: color.text, fontSize: 31, lineHeight: 37, fontWeight: "800", letterSpacing: -0.8, marginTop: 7 },
  caption: { color: color.textSecondary, fontSize: type.footnote, marginTop: 5 },
  metaRow: { flexDirection: "row", alignItems: "center", marginTop: 14 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#2F9B68", marginRight: 7 },
  metaText: { color: color.text, fontSize: type.caption, fontWeight: "700" },
  attribution: { color: color.textMuted, fontSize: 10, marginLeft: "auto" },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  loadingText: { color: color.textSecondary, fontSize: type.footnote },
});
