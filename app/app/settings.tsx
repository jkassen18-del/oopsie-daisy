import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { useRouter } from "expo-router";
import { BrandLogo } from "../src/components/BrandLogo";
import { getHealth, getAppVersion } from "../src/lib/api";
import { getPushEnabled, getThresholdOverride, setPushEnabled, setThresholdOverride } from "../src/lib/storage";
import { prepareNotifications, sendLocalTestNotification } from "../src/lib/notifications";
import { requestForegroundLocationPermission } from "../src/lib/notifications";
import { brand, color, radius, space, type } from "../src/theme";

export default function SettingsScreen() {
  const router = useRouter();
  const [defaultThreshold, setDefaultThreshold] = useState(5);
  const [threshold, setThreshold] = useState(5);
  const [push, setPush] = useState(true);
  const [lastRun, setLastRun] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([getHealth().catch(() => null), getThresholdOverride(), getPushEnabled()])
      .then(([health, override, enabled]) => {
        if (!active) return;
        const base = health?.thresholdDefault ?? 5;
        setDefaultThreshold(base);
        setThreshold(override ?? base);
        setPush(enabled);
        setLastRun(health?.lastRunAt ?? null);
      })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  const saveThreshold = async (value: number) => {
    const rounded = Math.round(value);
    setThreshold(rounded);
    await setThresholdOverride(rounded === defaultThreshold ? null : rounded);
    await prepareNotifications(rounded === defaultThreshold ? null : rounded, push);
  };
  const togglePush = async (value: boolean) => {
    setPush(value);
    await setPushEnabled(value);
    await prepareNotifications(threshold === defaultThreshold ? null : threshold, value);
  };
  const test = async () => {
    try {
      await sendLocalTestNotification();
      setMessage("A test notification has been scheduled on this device.");
    } catch {
      setMessage("Unable to schedule a test notification.");
    }
  };

  if (busy) return <View style={styles.loading}><ActivityIndicator color={brand.navy} /></View>;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.topbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()} style={styles.backButton}><Text style={styles.back}>‹</Text></Pressable>
        <Text style={styles.topbarTitle}>Preferences</Text>
        <View style={styles.topbarSpacer} />
      </View>

      <View style={styles.brandRow}>
        <BrandLogo size={58} />
        <View style={styles.brandCopy}><Text style={styles.eyebrow}>OOPSIE DAISY</Text><Text style={styles.brandCaption}>Make alerts work for you.</Text></View>
      </View>

      <Text style={styles.title}>Settings</Text>
      <Text style={styles.intro}>Fine-tune when you hear about road incidents.</Text>

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Alert preferences</Text><Text style={styles.sectionMeta}>DEVICE</Text></View>
      <View style={styles.panel}>
        <View style={styles.panelHeading}>
          <View style={styles.panelCopy}>
            <Text style={styles.label}>Confirmation threshold</Text>
            <Text style={styles.hint}>Only show incidents with at least this many confirmations.</Text>
          </View>
          <View style={styles.thresholdValue}><Text style={styles.value}>{threshold}+</Text></View>
        </View>
        <Slider accessibilityLabel="Confirmation threshold" minimumValue={1} maximumValue={20} step={1} value={threshold} onValueChange={setThreshold} onSlidingComplete={(value) => void saveThreshold(value)} minimumTrackTintColor={brand.navy} maximumTrackTintColor="#DDE2EA" thumbTintColor={brand.gold} />
        <View style={styles.range}><Text style={styles.rangeText}>1 confirmation</Text><Text style={styles.rangeText}>20 confirmations</Text></View>
        <Text style={styles.helper}>Server default: {defaultThreshold}. Matching the default removes your personal override.</Text>
      </View>

      <View style={styles.panel}>
        <View style={styles.switchRow}>
          <View style={styles.panelCopy}><Text style={styles.label}>Push notifications</Text><Text style={styles.hint}>Receive an alert when an incident crosses your threshold.</Text></View>
          <Switch accessibilityLabel="Push notifications" value={push} onValueChange={(value) => void togglePush(value)} trackColor={{ true: "#D5B24B" }} thumbColor={push ? brand.navy : "#D7DDE7"} />
        </View>
      </View>

      <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Device & diagnostics</Text><Text style={styles.sectionMeta}>STATUS</Text></View>
      <View style={styles.panel}>
        <View style={styles.statusRow}><View style={styles.panelCopy}><Text style={styles.label}>Last successful data fetch</Text><Text style={styles.hint}>{lastRun ? new Date(lastRun).toLocaleString() : "No successful run recorded"}</Text></View><View style={styles.statusDot} /></View>
        <View style={styles.separator} />
        <View style={styles.statusRow}><View style={styles.panelCopy}><Text style={styles.label}>App version</Text><Text style={styles.hint}>{getAppVersion()}</Text></View></View>
      </View>

      <Pressable accessibilityRole="button" style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]} onPress={() => void test()}><Text style={styles.primaryButtonText}>Send test notification</Text><Text style={styles.buttonArrow}>›</Text></Pressable>
      <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={() => void requestForegroundLocationPermission()}><Text style={styles.secondaryButtonText}>Manage map location permission</Text></Pressable>

      <View style={styles.legalPanel}>
        <Text style={styles.legalTitle}>A note on safety</Text>
        <Text style={styles.legal}>Oopsie Daisy is a personal information tool, not an emergency service or verified traffic authority. Accident data may be incomplete or inaccurate. Always call 112 in an emergency. Never use the app while driving.</Text>
      </View>
      {message && <Text accessibilityRole="alert" style={styles.message}>{message}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: color.canvas },
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { paddingTop: 54, paddingHorizontal: space.xl, paddingBottom: 40 },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 25 },
  backButton: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", justifyContent: "center" },
  back: { color: color.text, fontSize: 26, lineHeight: 29 },
  topbarTitle: { color: color.text, fontWeight: "700", fontSize: type.subheadline },
  topbarSpacer: { width: 40 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 22 },
  brandCopy: { flex: 1 },
  eyebrow: { color: brand.navy, fontWeight: "900", fontSize: 10, letterSpacing: 1.3 },
  brandCaption: { color: color.textMuted, fontSize: type.caption, marginTop: 4 },
  title: { color: color.text, fontSize: type.display, lineHeight: 42, fontWeight: "800", letterSpacing: -1, marginBottom: 6 },
  intro: { color: color.textSecondary, fontSize: type.body, lineHeight: 22, marginBottom: 28 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 11, marginTop: 5 },
  sectionTitle: { color: color.text, fontSize: 16, fontWeight: "800" },
  sectionMeta: { color: color.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  panel: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.lg, marginBottom: 12, borderWidth: 1, borderColor: color.border },
  panelHeading: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  panelCopy: { flex: 1, paddingRight: 10 },
  label: { color: color.text, fontWeight: "700", fontSize: type.subheadline },
  hint: { color: color.textSecondary, fontSize: type.caption, lineHeight: 17, marginTop: 5 },
  thresholdValue: { minWidth: 54, height: 46, borderRadius: radius.md, backgroundColor: color.highlight, alignItems: "center", justifyContent: "center" },
  value: { color: brand.navy, fontSize: 21, fontWeight: "800" },
  range: { flexDirection: "row", justifyContent: "space-between", marginTop: -3 },
  rangeText: { color: color.textMuted, fontSize: 10 },
  helper: { color: color.textMuted, fontSize: 10, lineHeight: 15, marginTop: 11 },
  switchRow: { flexDirection: "row", alignItems: "center" },
  statusRow: { flexDirection: "row", alignItems: "center", minHeight: 42 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#2F9B68" },
  separator: { height: 1, backgroundColor: color.border, marginVertical: 12 },
  primaryButton: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: brand.navy, borderRadius: radius.md, paddingHorizontal: 17, paddingVertical: 16, marginTop: 8 },
  pressed: { opacity: 0.82 },
  primaryButtonText: { color: color.inverse, fontSize: type.subheadline, fontWeight: "700" },
  buttonArrow: { color: color.inverse, fontSize: 22, lineHeight: 23 },
  secondaryButton: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, padding: 15, alignItems: "center", marginTop: 10 },
  secondaryButtonText: { color: color.text, fontSize: type.footnote, fontWeight: "700" },
  legalPanel: { backgroundColor: color.warningSubtle, borderRadius: radius.md, padding: 15, marginTop: 24 },
  legalTitle: { color: color.warning, fontSize: type.footnote, fontWeight: "800", marginBottom: 6 },
  legal: { color: "#62572F", fontSize: 11, lineHeight: 17 },
  message: { color: color.success, fontSize: type.caption, lineHeight: 17, marginTop: 12 },
});
