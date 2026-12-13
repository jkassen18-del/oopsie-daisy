import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { acceptDisclaimer } from "../src/lib/storage";
import { prepareNotifications, requestForegroundLocationPermission } from "../src/lib/notifications";

export default function OnboardingScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const continueApp = async () => {
    setBusy(true);
    try {
      await acceptDisclaimer();
      await prepareNotifications(null, true);
      await requestForegroundLocationPermission();
      router.replace("/");
    } finally { setBusy(false); }
  };
  return <View style={styles.screen}>
    <View style={styles.mark}><Text style={styles.flower}>✿</Text></View>
    <Text style={styles.eyebrow}>OOPSIE DAISY ALERTS</Text><Text style={styles.title}>A little heads-up for the road.</Text>
    <Text style={styles.body}>Get notified when accident reports around South Africa reach your chosen confirmation threshold. View the live feed and map, then open navigation if needed.</Text>
    <View style={styles.notice}><Text style={styles.noticeTitle}>Important safety notice</Text><Text style={styles.noticeText}>Not an emergency service. Call 112 in an emergency. Accident information may be delayed, incomplete or inaccurate. Never rely on this app for emergency decisions.</Text></View>
    <Pressable accessibilityRole="button" disabled={busy} style={styles.button} onPress={() => void continueApp()}><Text style={styles.buttonText}>{busy ? "Setting things up…" : "I understand — continue"}</Text></Pressable>
    <Text style={styles.footer}>We'll ask for notification and foreground location permissions. Your location is used only on your device to centre the map.</Text>
  </View>;
}
const styles = StyleSheet.create({ screen: { flex: 1, justifyContent: "center", padding: 28, backgroundColor: "#FFF9F4" }, mark: { width: 66, height: 66, borderRadius: 22, backgroundColor: "#FBE9DE", alignItems: "center", justifyContent: "center", marginBottom: 28 }, flower: { color: "#C85D3F", fontSize: 38 }, eyebrow: { color: "#C46B4C", fontWeight: "800", letterSpacing: 1.7, fontSize: 10 }, title: { fontSize: 34, lineHeight: 40, fontWeight: "900", color: "#282522", marginTop: 10 }, body: { color: "#77716D", lineHeight: 23, marginTop: 16, fontSize: 15 }, notice: { backgroundColor: "#FFF0E8", borderRadius: 16, padding: 17, marginTop: 26 }, noticeTitle: { color: "#A54D37", fontWeight: "800", marginBottom: 7 }, noticeText: { color: "#76564B", lineHeight: 20, fontSize: 13 }, button: { backgroundColor: "#C85D3F", padding: 17, borderRadius: 15, alignItems: "center", marginTop: 25 }, buttonText: { color: "#FFFFFF", fontWeight: "800" }, footer: { color: "#A39A94", textAlign: "center", fontSize: 11, lineHeight: 17, marginTop: 18 } });
