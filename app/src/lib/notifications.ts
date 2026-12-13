import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { registerDevice, updateDevice } from "./api";
import { getPushEnabled, getRegisteredToken, getThresholdOverride, setRegisteredToken } from "./storage";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

async function expoToken(): Promise<string> {
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  const result = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  return result.data;
}

export async function prepareNotifications(thresholdOverride: number | null, enabled: boolean): Promise<string | null> {
  if (Platform.OS !== "android") return null;
  try {
    const existing = await getRegisteredToken();
    await Notifications.setNotificationChannelAsync("accidents", {
      name: "Accident alerts", importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250], lightColor: "#E56B4A", sound: "default"
    });
    if (!enabled) {
      if (existing) await updateDevice(existing, thresholdOverride, false);
      return existing;
    }
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) return null;
    const token = await expoToken();
    await registerDevice(token, thresholdOverride, true, existing);
    await setRegisteredToken(token);
    return token;
  } catch (error) {
    console.warn("Push registration unavailable", error instanceof Error ? error.message : "unknown error");
    return null;
  }
}

export function subscribeToPushTokenRefresh() {
  return Notifications.addPushTokenListener(() => {
    void (async () => {
      try {
        const enabled = await getPushEnabled();
        const threshold = await getThresholdOverride();
        const token = await expoToken();
        const previous = await getRegisteredToken();
        await registerDevice(token, threshold, enabled, previous);
        await setRegisteredToken(token);
      } catch (error) {
        console.warn("Push token refresh registration failed", error instanceof Error ? error.message : "unknown error");
      }
    })();
  });
}

export async function sendLocalTestNotification(): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: { title: "Oopsie Daisy test", body: "Your notification settings are working.", sound: "default", channelId: "accidents", data: { localTest: true } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 1, channelId: "accidents" }
  });
}

export async function requestForegroundLocationPermission(): Promise<void> {
  try {
    const Location = await import("expo-location");
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return;
    const position = await Location.getLastKnownPositionAsync() ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const { setMapCenter } = await import("./storage");
    await setMapCenter([position.coords.longitude, position.coords.latitude]);
  } catch (error) { console.warn("Location permission unavailable", error instanceof Error ? error.message : "unknown error"); }
}
