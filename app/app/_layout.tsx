import { useEffect, useRef } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import * as Notifications from "expo-notifications";
import { getPushEnabled, getThresholdOverride, hasAcceptedDisclaimer } from "../src/lib/storage";
import { prepareNotifications, subscribeToPushTokenRefresh } from "../src/lib/notifications";

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const registrationStarted = useRef(false);
  useEffect(() => {
    let mounted = true;
    void hasAcceptedDisclaimer().catch(() => false).then((accepted) => {
      if (!mounted) return;
      if (!accepted && segments[0] !== "onboarding") router.replace("/onboarding");
      if (accepted && !registrationStarted.current) {
        registrationStarted.current = true;
        void Promise.all([getThresholdOverride(), getPushEnabled()]).then(([threshold, enabled]) => prepareNotifications(threshold, enabled)).catch(() => undefined);
      }
    });
    return () => { mounted = false; };
  }, [router, segments]);
  useEffect(() => {
    const openNotification = (response: Notifications.NotificationResponse | null) => {
      const id = response?.notification.request.content.data?.incidentId;
      if (typeof id === "string") router.push({ pathname: "/incident/[id]", params: { id } });
    };
    void Notifications.getLastNotificationResponseAsync().then(openNotification).catch(() => undefined);
    const subscription = Notifications.addNotificationResponseReceivedListener(openNotification);
    const tokenSubscription = subscribeToPushTokenRefresh();
    return () => { subscription.remove(); tokenSubscription.remove(); };
  }, [router]);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#FFFDF7" } }} />;
}
