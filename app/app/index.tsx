import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { IncidentCard } from "../src/components/IncidentCard";
import { BrandLogo } from "../src/components/BrandLogo";
import { getHealth, getIncidents, getSources } from "../src/lib/api";
import { getCachedIncidents, getThresholdOverride, setCachedIncidents } from "../src/lib/storage";
import type { SourceHealth } from "../src/types";
import { brand, color, radius, space, type } from "../src/theme";
import type { Incident } from "../src/types";

export default function AlertsScreen() {
  const router = useRouter();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const [threshold, setThreshold] = useState(5);
  const [error, setError] = useState<string | null>(null);
  const [sourceSummary, setSourceSummary] = useState("Checking public sources…");
  const [sources, setSources] = useState<SourceHealth[]>([]);
  const [showSources, setShowSources] = useState(false);

  const load = useCallback(async () => {
    try {
      const [health, override] = await Promise.all([getHealth(), getThresholdOverride()]);
      const resolved = override ?? health.thresholdDefault;
      setThreshold(resolved);
      const result = await getIncidents(resolved);
      setIncidents(result.incidents);
      await setCachedIncidents(result.incidents, result.fetchedAt);
      const sourceHealth = await getSources().catch(() => []);
      setSources(sourceHealth);
      const healthy = sourceHealth.filter((source) => source.status === "ok").length;
      setStale(result.stale || healthy === 0);
      setSourceSummary(sourceHealth.length ? `${healthy}/${sourceHealth.length} sources responding` : "Source status unavailable");
      setError(null);
    } catch (e) {
      const cached = await getCachedIncidents().catch(() => null);
      if (cached?.incidents.length) {
        setIncidents(cached.incidents);
        setStale(true);
        setSourceSummary("Offline · showing saved incidents");
      }
      setError(e instanceof Error ? e.message : "Unable to load alerts.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = setInterval(() => { void load(); }, 30_000);
    return () => clearInterval(interval);
  }, [load]);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} tintColor={brand.navy} />}
      >
        <View style={styles.topbar}>
          <View style={styles.brandLockup}>
            <BrandLogo size={46} />
            <View>
              <Text style={styles.eyebrow}>OOPSIE DAISY</Text>
              <Text style={styles.topbarCaption}>Road awareness</Text>
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Open settings" style={styles.settingsButton} onPress={() => router.push("/settings")}>
            <Text style={styles.settingsGlyph}>•••</Text>
          </Pressable>
        </View>

        <View style={styles.headingBlock}>
          <Text style={styles.kicker}>SOUTH AFRICA · LIVE FEED</Text>
          <Text style={styles.title}>A little heads-up.</Text>
          <Text style={styles.subtitle}>Public-source traffic and road incidents around Gauteng.</Text>
        </View>

        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSources }} onPress={() => setShowSources((value) => !value)} style={styles.sourceToggleRow}>
        <View><Text style={styles.sourceToggleTitle}>PUBLIC SOURCES</Text><Text style={styles.sourceToggleSummary}>{sourceSummary}</Text></View>
        <Text style={styles.sourceToggleAction}>{showSources ? "Hide" : "Details"}</Text>
      </Pressable>
      {showSources && <View style={styles.sourcesPanel}>
        {sources.map((source) => <View key={source.id} style={styles.sourceRow}>
          <View style={styles.sourceRowCopy}><Text style={styles.sourceName}>{source.label}</Text><Text style={styles.sourceMeta}>{source.lastSuccessAt ? "Last success " + new Date(source.lastSuccessAt).toLocaleTimeString() : "Waiting for first fetch"}</Text>{source.error ? <Text style={styles.sourceError}>{source.error}</Text> : null}</View>
          <View style={styles.sourceStatus}><Text style={styles.sourceStatusText}>{source.status.toUpperCase()}</Text><Text style={styles.sourceCount}>{source.lastItemCount} items</Text></View>
        </View>)}
        {!sources.length && <Text style={styles.sourceMeta}>Source diagnostics are unavailable.</Text>}
      </View>}
      <View style={styles.summary}>
          <View style={styles.summaryMain}>
            <Text style={styles.summaryLabel}>DETECTED INCIDENTS</Text>
            {loading ? <ActivityIndicator style={styles.summaryLoader} color={brand.navy} /> : <Text style={styles.summaryCount}>{incidents.length}</Text>}
            <Text style={styles.summaryFoot}>Waze: {threshold}+ confirmations · public sources included</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summarySide}>
            <View style={styles.liveDot} />
            <Text style={styles.summarySideTitle}>{stale ? "Delayed feed" : "Monitoring"}</Text>
            <Text style={styles.summarySideText}>{stale ? "Last saved snapshot" : sourceSummary}</Text>
          </View>
        </View>

        <View style={styles.navigation}>
          <View style={styles.activeNavigation}><Text style={styles.activeNavigationText}>Alerts</Text></View>
          <Pressable accessibilityRole="button" onPress={() => router.push("/map")} style={styles.navigationItem}><Text style={styles.navigationText}>Map</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push("/jobs")} style={styles.navigationItem}><Text style={styles.navigationText}>Jobs</Text></Pressable>
        </View>

        {stale && <View accessibilityRole="alert" style={styles.notice}><Text style={styles.noticeText}>Showing the last successful feed. Updates may be delayed.</Text></View>}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Nearby activity</Text>
            <Text style={styles.sectionCaption}>MAJOR, MINOR and UNKNOWN reports</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => { setRefreshing(true); void load(); }}><Text style={styles.refreshText}>Refresh</Text></Pressable>
        </View>

        {loading ? (
          <View style={styles.state}><ActivityIndicator color={brand.navy} /><Text style={styles.stateText}>Checking the latest reports…</Text></View>
        ) : error ? (
          <View style={styles.state}>
            <Text style={styles.stateTitle}>Can't reach the alert service</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable accessibilityRole="button" style={styles.retryButton} onPress={() => { setLoading(true); void load(); }}><Text style={styles.retryText}>Try again</Text></Pressable>
          </View>
        ) : incidents.length ? (
          incidents.map((incident) => <IncidentCard key={incident.id} incident={incident} onPress={() => router.push({ pathname: "/incident/[id]", params: { id: incident.id } })} />)
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>✓</Text></View>
            <Text style={styles.stateTitle}>All clear for now</Text>
            <Text style={styles.stateText}>No current reports from the configured sources.</Text>
          </View>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>Information is indicative only. Oopsie Daisy is not an emergency service.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/settings")}><Text style={styles.footerLink}>Preferences</Text></Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.canvas },
  content: { paddingTop: 58, paddingHorizontal: space.xl, paddingBottom: 36 },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 34 },
  brandLockup: { flexDirection: "row", alignItems: "center", gap: 10 },
  eyebrow: { color: brand.navy, fontSize: 11, fontWeight: "900", letterSpacing: 1.2 },
  topbarCaption: { color: color.textMuted, fontSize: type.caption, marginTop: 3 },
  settingsButton: { width: 42, height: 42, borderRadius: radius.pill, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, alignItems: "center", justifyContent: "center" },
  settingsGlyph: { color: brand.navy, fontWeight: "900", fontSize: 16, letterSpacing: 1 },
  headingBlock: { marginBottom: space.xl },
  kicker: { color: color.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  title: { color: color.text, fontSize: type.display, lineHeight: 42, fontWeight: "800", letterSpacing: -1.2, marginTop: 9 },
  subtitle: { color: color.textSecondary, fontSize: type.body, lineHeight: 23, marginTop: 8, maxWidth: 310 },
  sourceToggleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14, backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, marginBottom: 8 },
  sourceToggleTitle: { color: color.textMuted, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  sourceToggleSummary: { color: color.textSecondary, fontSize: type.caption, marginTop: 4 },
  sourceToggleAction: { color: brand.navy, fontSize: type.caption, fontWeight: "800" },
  sourcesPanel: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, paddingHorizontal: 14, marginBottom: 14 },
  sourceRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: color.border },
  sourceRowCopy: { flex: 1, paddingRight: 10 },
  sourceName: { color: color.text, fontSize: type.caption, fontWeight: "800" },
  sourceMeta: { color: color.textMuted, fontSize: 10, marginTop: 3 },
  sourceError: { color: color.danger, fontSize: 10, marginTop: 3 },
  sourceStatus: { alignItems: "flex-end" },
  sourceStatusText: { color: color.textSecondary, fontSize: 8, fontWeight: "900", letterSpacing: 0.5 },
  sourceCount: { color: color.textMuted, fontSize: 10, marginTop: 3 },
  summary: { flexDirection: "row", alignItems: "center", backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.xl, padding: space.lg, marginBottom: 26 },
  summaryMain: { flex: 1 },
  summaryLabel: { color: color.textMuted, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  summaryCount: { color: brand.navy, fontSize: 38, lineHeight: 46, fontWeight: "800", marginTop: 4 },
  summaryLoader: { alignSelf: "flex-start", marginTop: 13, marginBottom: 15 },
  summaryFoot: { color: color.textSecondary, fontSize: type.caption, marginTop: 1 },
  summaryDivider: { width: 1, height: 62, backgroundColor: color.border, marginHorizontal: space.lg },
  summarySide: { flex: 0.9 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#2F9B68", marginBottom: 9 },
  summarySideTitle: { color: color.text, fontWeight: "700", fontSize: type.subheadline },
  summarySideText: { color: color.textMuted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  navigation: { flexDirection: "row", backgroundColor: "#F0F1F4", borderRadius: radius.md, padding: 4, marginBottom: 26 },
  activeNavigation: { flex: 1, borderRadius: 9, backgroundColor: color.surface, paddingVertical: 10, alignItems: "center" },
  activeNavigationText: { color: color.text, fontSize: type.subheadline, fontWeight: "700" },
  navigationItem: { flex: 1, paddingVertical: 10, alignItems: "center" },
  navigationText: { color: color.textSecondary, fontSize: type.subheadline, fontWeight: "600" },
  notice: { backgroundColor: color.warningSubtle, borderRadius: radius.md, padding: 12, marginBottom: 18 },
  noticeText: { color: color.warning, fontSize: type.footnote, lineHeight: 18 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  sectionTitle: { color: color.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  sectionCaption: { color: color.textMuted, fontSize: type.caption, marginTop: 4 },
  refreshText: { color: color.text, fontWeight: "700", fontSize: type.footnote, padding: 8 },
  state: { minHeight: 150, justifyContent: "center", alignItems: "center", padding: space.xl, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border },
  stateTitle: { color: color.text, fontWeight: "800", fontSize: 17, textAlign: "center" },
  stateText: { color: color.textSecondary, fontSize: type.footnote, lineHeight: 19, textAlign: "center", marginTop: 7 },
  retryButton: { marginTop: 16, paddingHorizontal: 18, paddingVertical: 10, backgroundColor: brand.navy, borderRadius: radius.pill },
  retryText: { color: color.inverse, fontWeight: "700", fontSize: type.footnote },
  emptyState: { minHeight: 190, justifyContent: "center", alignItems: "center", padding: space.xl, backgroundColor: color.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border },
  emptyMark: { width: 42, height: 42, borderRadius: 21, backgroundColor: color.successSubtle, alignItems: "center", justifyContent: "center", marginBottom: 13 },
  emptyMarkText: { color: color.success, fontSize: 20, fontWeight: "800" },
  footer: { borderTopWidth: 1, borderTopColor: color.border, marginTop: 24, paddingTop: 16, alignItems: "center" },
  footerText: { color: color.textMuted, fontSize: 10, lineHeight: 16, textAlign: "center" },
  footerLink: { color: color.text, fontSize: type.caption, fontWeight: "700", marginTop: 8 },
});
