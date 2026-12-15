import { StyleSheet, Text, View } from "react-native";
import type { SourceHealth } from "../types";
import { color, radius, space, type } from "../theme";

type Tone = { label: string; text: string; background: string };

/** Status is always spelled out in text; colour only reinforces it. */
export function sourceTone(source: SourceHealth): Tone {
  if (!source.enabled || source.status === "disabled") return { label: "OFF", text: color.textSecondary, background: color.surfaceSubtle };
  if (source.status === "ok") return { label: "OK", text: color.success, background: color.successSubtle };
  if (source.status === "backoff") return { label: "RETRYING", text: color.warning, background: color.warningSubtle };
  return { label: "DEGRADED", text: color.danger, background: color.dangerSubtle };
}

/** Summary counts enabled sources only, so a deliberately disabled source is not reported as an outage. */
export function sourceSummary(sources: SourceHealth[]): string {
  const enabled = sources.filter((source) => source.enabled && source.status !== "disabled");
  if (!sources.length) return "Source status unavailable";
  const healthy = enabled.filter((source) => source.status === "ok").length;
  const off = sources.length - enabled.length;
  return `${healthy}/${enabled.length} sources responding` + (off ? ` · ${off} off` : "");
}

export function healthySourceCount(sources: SourceHealth[]): number {
  return sources.filter((source) => source.enabled && source.status === "ok").length;
}

function lastSeen(source: SourceHealth): string {
  if (!source.enabled || source.status === "disabled") return "Not collected";
  return source.lastSuccessAt ? "Updated " + new Date(source.lastSuccessAt).toLocaleTimeString() : "Waiting for first fetch";
}

export function SourceStatusList({ sources }: { sources: SourceHealth[] }) {
  if (!sources.length) return <View style={styles.panel}><Text style={styles.meta}>Source diagnostics are unavailable.</Text></View>;
  return (
    <View style={styles.panel}>
      {sources.map((source, index) => {
        const tone = sourceTone(source);
        const off = tone.label === "OFF";
        return (
          <View
            key={source.id}
            accessible
            accessibilityLabel={`${source.label}: ${tone.label}. ${lastSeen(source)}. ${off ? "" : source.lastItemCount + " items."} ${source.error ?? ""}`}
            style={[styles.row, index === sources.length - 1 && styles.lastRow]}
          >
            <View style={styles.copy}>
              <Text style={styles.name}>{source.label}</Text>
              <Text style={styles.meta}>{lastSeen(source)}{off ? "" : ` · ${source.lastItemCount} items`}</Text>
              {source.error ? <Text style={[styles.meta, !off && styles.error]}>{source.error}</Text> : null}
            </View>
            <View style={[styles.chip, { backgroundColor: tone.background }]}>
              <Text style={[styles.chipText, { color: tone.text }]}>{tone.label}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.border, borderRadius: radius.md, paddingHorizontal: space.md + 2, marginBottom: space.md + 2 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: color.border },
  lastRow: { borderBottomWidth: 0 },
  copy: { flex: 1, paddingRight: space.md },
  name: { color: color.text, fontSize: type.subheadline, fontWeight: "700" },
  meta: { color: color.textMuted, fontSize: type.caption, lineHeight: 16, marginTop: 3 },
  error: { color: color.danger },
  chip: { borderRadius: radius.pill, paddingHorizontal: space.sm + 2, paddingVertical: space.xs },
  chipText: { fontSize: type.caption, fontWeight: "800", letterSpacing: 0.4 },
});
