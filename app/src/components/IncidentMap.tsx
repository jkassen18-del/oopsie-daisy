import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Map, Camera, GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import type { Incident } from "../types";

const OSM_STYLE = {
  version: 8 as const,
  sources: { osm: { type: "raster" as const, tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
  layers: [{ id: "osm", type: "raster" as const, source: "osm", minzoom: 0, maxzoom: 19 }]
};

export function IncidentMap({ incidents, onSelect, userCenter }: { incidents: Incident[]; onSelect: (id: string) => void; userCenter?: [number, number] | null }) {
  const plotted = incidents.filter((incident): incident is Incident & { lat: number; lng: number } => typeof incident.lat === "number" && typeof incident.lng === "number");
  const shape = useMemo(() => ({
    type: "FeatureCollection" as const,
    features: plotted.map((incident) => ({
      type: "Feature" as const,
      id: incident.id,
      properties: { id: incident.id, severity: incident.severity },
      geometry: { type: "Point" as const, coordinates: [incident.lng, incident.lat] }
    }))
  }), [plotted]);
  const center = userCenter ?? (plotted[0] ? [plotted[0].lng, plotted[0].lat] as [number, number] : [28.0473, -26.2041] as [number, number]);
  return (
    <View style={styles.container}>
      <Map mapStyle={OSM_STYLE} style={StyleSheet.absoluteFill} logo attribution>
        <Camera center={center} zoom={incidents.length ? 8 : 5} />
        <GeoJSONSource id="accidents" data={shape} onPress={(event) => {
          const feature = event.nativeEvent.features?.[0];
          const id = feature?.properties?.id;
          if (typeof id === "string") onSelect(id);
        }}>
          <Layer id="accident-points" type="circle" source="accidents" paint={{
            "circle-radius": 8,
            "circle-color": ["match", ["get", "severity"], "high", "#B93832", "medium", "#E58B3B", "low", "#5D9D79", "#777777"],
            "circle-stroke-color": "#FFFFFF",
            "circle-stroke-width": 2
          }} />
        </GeoJSONSource>
      </Map>
    </View>
  );
}
const styles = StyleSheet.create({ container: { flex: 1, overflow: "hidden", borderRadius: 18, backgroundColor: "#F1F3F7" } });
