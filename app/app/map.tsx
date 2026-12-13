import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { IncidentMap } from "../src/components/IncidentMap";
import { getHealth, getIncidents } from "../src/lib/api";
import type { Incident } from "../src/types";
import { getMapCenter, getThresholdOverride } from "../src/lib/storage";

export default function MapScreen() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [userCenter, setUserCenter] = useState<[number, number] | null>(null);
  useEffect(() => { let active = true; void Promise.all([getHealth(), getThresholdOverride(), getMapCenter()]).then(([health, override, center]) => getIncidents(override ?? health.thresholdDefault).then((data) => ({ data, center }))).then(({ data, center }) => { if (active) { setIncidents(data.incidents); setUserCenter(center); } }).catch((error: unknown) => console.warn("Map feed unavailable", error)).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, []);
  return <View style={styles.screen}>
    <View style={styles.header}><Pressable onPress={() => router.back()}><Text style={styles.back}>‹ Alerts</Text></Pressable><Text style={styles.title}>Accident map</Text><Text style={styles.caption}>Tap a marker for details · © OpenStreetMap</Text></View>
    {loading ? <ActivityIndicator style={{ flex: 1 }} color="#C85D3F" /> : <IncidentMap incidents={incidents} userCenter={userCenter} onSelect={(id) => router.push({ pathname: "/incident/[id]", params: { id } })} />}
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1, paddingTop: 56, paddingHorizontal: 16, paddingBottom: 16 }, header: { marginBottom: 14 }, back: { color: "#C85D3F", fontWeight: "700", marginBottom: 10 }, title: { color: "#282522", fontSize: 25, fontWeight: "800" }, caption: { color: "#817872", marginTop: 4, fontSize: 12 } });
