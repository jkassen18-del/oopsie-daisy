# App-specific instructions

Use the supplied brand asset at `app/assets/logo.png` for the Oopsie Daisy identity. Follow `docs/BRAND.md`: deep navy `#14264B`, golden yellow `#FFB512`, warm white `#FFFDF7`, pale gold `#FFF2C6`. Keep the daisy/warning wordmark undistorted and preserve accessible contrast and emergency-safety language.

Read the repository root `AGENTS.md`, `.github/copilot-instructions.md`, `PROJECT.md`, and `RUNBOOK.md` before changing the Expo app.

- Use Expo SDK 58, React Native 0.88 and TypeScript strict. Run `npx expo install --fix` after dependency changes and `npx expo-doctor` before EAS builds.
- MapLibre React Native v11 uses `Map`, `Camera` with `center`/`zoom`, `GeoJSONSource`, and `Layer`. It requires a custom native build; do not claim Expo Go support.
- Keep all location access foreground-only. Store the map-centre coordinates locally; never send location to the Worker.
- Use Expo Push Service and Expo tokens. Android delivery still needs the FCM V1 credentials documented in `RUNBOOK.md`; do not add Firebase messaging client libraries.
- Preserve the first-launch emergency disclaimer, `tel:112`, map/list/detail/settings routes and notification cold-start handling.
- Keep API base URL public config only; never put Apify credentials in the app.
- Run app TypeScript checks and EAS build validation where available. Record native build limitations honestly.
