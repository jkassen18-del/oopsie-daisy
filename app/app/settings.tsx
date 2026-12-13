import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useRouter } from "expo-router";
import { BrandLogo } from "../src/components/BrandLogo";
import { getHealth, getAppVersion } from "../src/lib/api";
import { getPushEnabled, getThresholdOverride, setPushEnabled, setThresholdOverride } from "../src/lib/storage";
import { prepareNotifications, sendLocalTestNotification } from "../src/lib/notifications";
import { requestForegroundLocationPermission } from "../src/lib/notifications";

export default function SettingsScreen() {
  const router = useRouter();
  const [defaultThreshold, setDefaultThreshold] = useState(5);
  const [threshold, setThreshold] = useState(5);
  const [push, setPush] = useState(true);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { let active = true; void Promise.all([getHealth().catch(() => null), getThresholdOverride(), getPushEnabled()]).then(([health, override, enabled]) => { if (!active) return; const base = health?.thresholdDefault ?? 5; setDefaultThreshold(base); setThreshold(override ?? base); setPush(enabled); setLastRun(health?.lastRunAt ?? null); }).finally(() => { if (active) setBusy(false); }); return () => { active = false; }; }, []);
  const saveThreshold = async (value: number) => { const rounded = Math.round(value); setThreshold(rounded); await setThresholdOverride(rounded === defaultThreshold ? null : rounded); await prepareNotifications(rounded === defaultThreshold ? null : rounded, push); };
  const togglePush = async (value: boolean) => { setPush(value); await setPushEnabled(value); await prepareNotifications(threshold === defaultThreshold ? null : threshold, value); };
  const test = async () => { try { await sendLocalTestNotification(); setMessage("A test notification has been scheduled on this device."); } catch { setMessage("Unable to schedule a test notification."); } };
  if (busy) return <ActivityIndicator style={{ flex: 1 }} color="#14264B" />;
  return <View style={styles.screen}>
    <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.back}>‹ Back</Text></Pressable><View style={styles.brand}><BrandLogo size={104} /></View><Text style={styles.title}>Settings</Text>
    <View style={styles.section}><Text style={styles.label}>Confirmation threshold</Text><Text style={styles.value}>{threshold}+ reports</Text><Slider accessibilityLabel="Confirmation threshold" minimumValue={1} maximumValue={20} step={1} value={threshold} onValueChange={setThreshold} onSlidingComplete={(value) => void saveThreshold(value)} minimumTrackTintColor="#14264B" maximumTrackTintColor="#D8DFEA" thumbTintColor="#14264B" /><View style={styles.range}><Text>1</Text><Text>20</Text></View><Text style={styles.hint}>Default from server: {defaultThreshold}. Matching the default removes your personal override.</Text></View>
    <View style={styles.sectionRow}><View style={{ flex: 1 }}><Text style={styles.label}>Push notifications</Text><Text style={styles.hint}>Receive alerts when incidents cross your threshold.</Text></View><Switch accessibilityLabel="Push notifications" value={push} onValueChange={(value) => void togglePush(value)} trackColor={{ true: "#E9B83B" }} thumbColor={push ? "#14264B" : "#D7DDE7"} /></View>
    <Pressable accessibilityRole="button" style={styles.button} onPress={() => void test()}><Text style={styles.buttonText}>Send test notification</Text></Pressable>
    <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void requestForegroundLocationPermission()}><Text style={styles.secondaryText}>Manage map location permission</Text></Pressable>
    <View style={styles.section}><Text style={styles.label}>Last successful data fetch</Text><Text style={styles.hint}>{lastRun ? new Date(lastRun).toLocaleString() : "No successful run recorded"}</Text></View>
    <View style={styles.section}><Text style={styles.label}>App version</Text><Text style={styles.hint}>{getAppVersion()}</Text></View>
    <Text style={styles.legal}>Oopsie Daisy Alerts is a personal information tool, not an emergency service. Always call 112 in an emergency. Accident data may be incomplete or inaccurate.</Text>
    {message && <Text style={styles.message}>{message}</Text>}
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1, paddingTop: 58, paddingHorizontal: 22 }, back: { color: "#14264B", fontWeight: "700", marginBottom: 14 }, brand: { alignItems: "flex-start", marginBottom: 6 }, title: { color: "#14264B", fontSize: 29, fontWeight: "800", marginBottom: 24 }, section: { backgroundColor: "#FFFFFF", padding: 17, borderRadius: 16, marginBottom: 14, borderWidth: 1, borderColor: "#E7EAF0" }, sectionRow: { backgroundColor: "#FFFFFF", padding: 17, borderRadius: 16, marginBottom: 14, borderWidth: 1, borderColor: "#E7EAF0", flexDirection: "row", alignItems: "center" }, label: { color: "#14264B", fontWeight: "700", fontSize: 15 }, value: { color: "#14264B", fontWeight: "800", fontSize: 18, marginTop: 5 }, hint: { color: "#66718A", fontSize: 12, lineHeight: 18, marginTop: 5 }, range: { flexDirection: "row", justifyContent: "space-between" }, button: { backgroundColor: "#14264B", borderRadius: 14, padding: 16, alignItems: "center", marginTop: 8 }, buttonText: { color: "#FFFFFF", fontWeight: "800" }, secondary: { backgroundColor: "#FFF1C2", borderRadius: 14, padding: 15, alignItems: "center", marginTop: 10 }, secondaryText: { color: "#14264B", fontWeight: "700" }, legal: { color: "#7D879A", fontSize: 11, lineHeight: 17, marginTop: 8 }, message: { color: "#567B65", fontSize: 12, marginTop: 12 } });
