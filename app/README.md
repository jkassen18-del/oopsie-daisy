# Oopsie Daisy Alerts — Android app

<div align="center">
  <img src="assets/logo.png" alt="Oopsie Daisy logo" width="260" />
</div>

The Expo Router Android client for Oopsie Daisy Alerts. It provides safety onboarding, a qualifying incident feed, MapLibre map, incident detail, navigation, Call 112, threshold settings and Expo remote-push registration. The visual identity is deep navy, warm white and golden yellow.

## Local development

```bash
npm install
npx expo install --fix
npx tsc --noEmit
npx expo-doctor
npx expo start
```

The app uses `EXPO_PUBLIC_API_BASE`; Android emulator development defaults to `http://10.0.2.2:8787`. MapLibre v11 is native and requires a custom build; **Expo Go is not supported**.

## Android preview APK

```bash
npx eas-cli build --platform android --profile preview
```

EAS authentication and Android FCM V1 credentials plus a matching `google-services.json` are needed for remote push tests. The build profile is configured in `eas.json`. See the repository [RUNBOOK](../RUNBOOK.md) for full setup.

## Safety

The app is not an emergency service. It may display delayed, incomplete or inaccurate incident information. Call 112 in an emergency and never interact with the app while driving. Foreground map-centre location remains on-device.
