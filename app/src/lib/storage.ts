import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  accepted: "oopsie.disclaimer.accepted.v1",
  threshold: "oopsie.threshold.override.v1",
  pushEnabled: "oopsie.push.enabled.v1"
} as const;

export async function hasAcceptedDisclaimer(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.accepted)) === "true";
}
export async function acceptDisclaimer(): Promise<void> {
  await AsyncStorage.setItem(KEYS.accepted, "true");
}
export async function getThresholdOverride(): Promise<number | null> {
  const value = await AsyncStorage.getItem(KEYS.threshold);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 20 ? parsed : null;
}
export async function setThresholdOverride(value: number | null): Promise<void> {
  if (value === null) await AsyncStorage.removeItem(KEYS.threshold);
  else await AsyncStorage.setItem(KEYS.threshold, String(Math.max(1, Math.min(20, Math.round(value)))));
}
export async function getPushEnabled(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.pushEnabled)) !== "false";
}
export async function setPushEnabled(value: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.pushEnabled, String(value));
}

const TOKEN_KEY = "oopsie.expo.push.token.v1";
export async function getRegisteredToken(): Promise<string | null> { return AsyncStorage.getItem(TOKEN_KEY); }
export async function setRegisteredToken(token: string): Promise<void> { await AsyncStorage.setItem(TOKEN_KEY, token); }
const MAP_CENTER_KEY = "oopsie.map.center.v1";
export async function getMapCenter(): Promise<[number, number] | null> {
  const raw = await AsyncStorage.getItem(MAP_CENTER_KEY);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value) && value.length === 2 && typeof value[0] === "number" && typeof value[1] === "number") return [value[0], value[1]];
  } catch { return null; }
  return null;
}
export async function setMapCenter(value: [number, number]): Promise<void> { await AsyncStorage.setItem(MAP_CENTER_KEY, JSON.stringify(value)); }
