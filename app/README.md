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

## Standalone Android APK (recommended for phone installation)

Use the **Android APK (standalone release)** GitHub Actions workflow. It builds the Android `release` variant, embeds the Metro/Hermes JavaScript bundle, verifies that the bundle is present inside the APK, and uploads the artifact:

`oopsie-daisy-alerts-android-standalone-release-apk`

1. Open the repository's **Actions** tab.
2. Open **Android APK (standalone release)** and select the successful run for the branch you want.
3. Download the `oopsie-daisy-alerts-android-standalone-release-apk` artifact.
4. Extract the ZIP and install `app-release.apk` on your Android phone.

This APK does **not** require Metro or a development computer. The separate **Android APK (debug - Metro required)** workflow is for development only; do not install that artifact when you want the app to run independently.

Set the GitHub repository variable `EXPO_PUBLIC_API_BASE` to the HTTPS URL of your deployed Oopsie Daisy Worker before building if you want the installed app to load live incidents. Without it, the workflow warns and the app falls back to the Android emulator development URL, which is not reachable from a physical phone.

## EAS preview APK

```bash
npx eas-cli build --platform android --profile preview
```

EAS authentication and Android FCM V1 credentials plus a matching `google-services.json` are needed for remote push tests. The build profile is configured in `eas.json`. See the repository [RUNBOOK](../RUNBOOK.md) for full setup.

## Safety

The app is not an emergency service. It may display delayed, incomplete or inaccurate incident information. Call 112 in an emergency and never interact with the app while driving. Foreground map-centre location remains on-device.
