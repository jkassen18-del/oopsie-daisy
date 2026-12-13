# Project: Oopsie Daisy Alerts

## Objective
A personal Android app that notifies its owner when a South African road accident in an existing Apify Waze-based dataset reaches a configurable confirmation threshold.

## Runtime architecture

```text
Apify schedule (every 2 min)
  -> ACTOR.RUN.SUCCEEDED webhook
  -> Cloudflare Worker + Hono
  -> defensive normalization + threshold transition/dedupe
  -> Expo Push Service
  -> Android device
```

The existing MCP server is for ChatGPT development-time querying only. It is not an app dependency and is never called by the mobile app or Worker.

## Stack
- App: Expo React Native, TypeScript strict, expo-router, MapLibre Native with OpenStreetMap raster tiles, foreground-only expo-location, expo-notifications remote push, AsyncStorage.
- Backend: Cloudflare Workers, Hono, KV, D1.
- Build: EAS Android preview APK.

## Scope
- Disclaimer and permission onboarding.
- Qualifying accident list and map, incident details, Google Maps navigation, Call 112.
- Device threshold override, push toggle, last successful fetch and local test notification.
- Apify webhook, defensive Waze field mapping, stale snapshot fallback, mock feed and optional 15-minute safety-net cron.
- Unit tests, D1 migration, RUNBOOK and KNOWN_LIMITATIONS.

## Non-goals
Radio/scanner interception, CCTV access, emergency dispatch, crowdsourced user reports and fleet-driver mode.

## Data and safety decisions
- No background location permission. Foreground coordinates are stored locally and used only to centre the map; the app does not transmit location to the Worker.
- Push tokens are stored in D1 for delivery and must not be written to logs.
- `nThumbsUp` is a confirmation proxy, not a literal independent report count.
- Waze scraping terms must be resolved before commercial use.
- OSM raster tiles are for low-volume prototype use with attribution; respect the tile usage policy.
- The app is not an emergency service. Call 112 in an emergency.

## Verification
See `worker/package.json`, `app/package.json`, and `RUNBOOK.md`. EAS native APK builds and physical-device remote push must be tested separately from local TypeScript/unit checks.
