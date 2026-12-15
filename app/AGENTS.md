# App-specific instructions

Use the supplied brand asset at `app/assets/logo.png` for the Oopsie Daisy identity. Follow `docs/BRAND.md`: deep navy `#14264B`, golden yellow `#FFB512`, warm white `#FFFDF7`, pale gold `#FFF2C6`. Keep the daisy/warning wordmark undistorted and preserve accessible contrast and emergency-safety language.

## Design system
Read `docs/APPLE-VERCEL-DESIGN.md` and the root `AGENTS.md` before changing the Expo UI. The Enterprise Design Systems repository is a visual reference:
- Apple: https://github.com/jkassen18-del/enterprise-design-systems/tree/main/Apple
- Vercel: https://github.com/jkassen18-del/enterprise-design-systems/tree/main/Vercel

Translate reference principles into native React Native components. Do not copy web CSS, add a web-only design dependency, or use Apple/Vercel logos or brand assets. Preserve the Oopsie Daisy logo and color identity. Use semantic tokens from `src/theme.ts` for colors, spacing, radius, typography and elevation. New shared UI patterns should be reusable rather than repeated as screen-specific style fragments.

## Required repository context
Read the repository root `AGENTS.md`, `.github/copilot-instructions.md`, `PROJECT.md`, `RUNBOOK.md`, `docs/BRAND.md` and `docs/APPLE-VERCEL-DESIGN.md` before changing the Expo app.

## Runtime and safety
- Use Expo SDK 58, React Native 0.88 and TypeScript strict. Run `npx expo install --fix` after dependency changes and `npx expo-doctor` before EAS builds.
- MapLibre React Native v11 uses `Map`, `Camera` with `center`/`zoom`, `GeoJSONSource`, and `Layer`. It requires a custom native build; do not claim Expo Go support.
- Keep all location access foreground-only. Store the map-centre coordinates locally; never send location to the Worker.
- Use Expo Push Service and Expo tokens. Android delivery still needs the FCM V1 credentials documented in `RUNBOOK.md`; do not add Firebase messaging client libraries.
- The incident feed refreshes every 30 seconds while the app is foregrounded. Do not promise background polling at that interval. Display source-provided first/last-seen timestamps and mark cached detail views as offline snapshots.
- Public-source reports may not contain coordinates. Keep them in the list and never invent map pins; only plot real source coordinates.
- Tow-job attendance/completion and its history are prototype-local in AsyncStorage; make the local-only limitation visible and do not imply cross-device sync.
- Preserve the first-launch emergency disclaimer, `tel:112`, map/list/detail/settings routes and notification cold-start handling.
- Keep API base URL public config only; never put Apify credentials in the app.
- Run app TypeScript checks and EAS build validation where available. Record native build limitations honestly.
- Respect safe areas, platform conventions, readable dynamic text, accessible labels and touch targets. Never convey incident severity by color alone.
