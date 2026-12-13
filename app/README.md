# Oopsie Daisy Alerts — Android app

Expo Router Android client for the Oopsie Daisy Alerts Worker. It provides first-launch safety onboarding, qualifying incident list/map/detail, Call 112, navigation, threshold settings and Expo remote push registration.

## Run locally

```bash
npm install
npx expo install --fix
npx expo-doctor
npx expo start
```

The app talks to `EXPO_PUBLIC_API_BASE`; Android emulator development defaults to `http://10.0.2.2:8787`. MapLibre v11 is native and requires a custom build, not Expo Go. See the repository `RUNBOOK.md` for EAS APK instructions and Android FCM credential requirements.
