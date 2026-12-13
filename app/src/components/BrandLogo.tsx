import { Image, StyleSheet, View } from "react-native";

export function BrandLogo({ size = 112 }: { size?: number }) {
  return (
    <View accessibilityLabel="Oopsie Daisy Alerts" accessible style={[styles.frame, { width: size, height: size }]}>
      <Image source={require("../../assets/logo.png")} resizeMode="contain" style={styles.image} />
    </View>
  );
}

const styles = StyleSheet.create({ frame: { alignItems: "center", justifyContent: "center" }, image: { width: "100%", height: "100%" } });
