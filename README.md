<div align="center">
  <img src="app/assets/logo.png" alt="Oopsie Daisy Alerts logo" width="280" />
</div>

# Oopsie Daisy Alerts

**A friendly heads-up for South African roads.** Oopsie Daisy is a Johannesburg-focused road-awareness app. It collects permitted public traffic pages, RSS and verified GeoJSON hazards, with the existing Apify/Waze feed retained as an optional source.

> **Safety first:** Oopsie Daisy is an information tool, not an emergency service or verified traffic authority. Information can be delayed, incomplete or inaccurate. Call **112** in an emergency. Never use the app while driving.

## What it does

- Shows MAJOR, MINOR and UNKNOWN road incidents, closures, congestion and verified road hazards in a refreshable list and MapLibre map.
- Collects public sources once per minute and refreshes the app every 30 seconds while foregrounded.
- Shows source health, source provenance, first/last-seen timestamps, stale/offline state and cached incidents.
- Lets a tow operator track En route → Arrived → Job completed, or mark Not attended, add notes and filter the timestamped local job history.
- Opens incident details, Google Maps navigation and the phone dialler for 112.
- Lets the device owner choose a confirmation threshold from 1–20 and toggle push alerts.
- Sends one-time Android alerts for newly detected recent public-source accidents and major road events; the optional Apify feed retains its per-device confirmation threshold.
- Keeps foreground map-centre location on the device; coordinates are never sent to the Worker.

## Architecture

```text
Public RSS / HTML / GeoJSON sources (Worker cron, every minute)
  -> bounded fetch + source-specific parsing + health/backoff
  -> normalize + classify + cross-source dedupe (KV)
Optional Apify actor webhook / safety-net poll
  -> same incident pipeline
Cloudflare Worker / Hono
  -> incident snapshot + Expo Push Service
  -> Oopsie Daisy Android app (30s foreground refresh)
```

The Apify MCP wrapper is development-time tooling only. It is not shipped in the Android app or Worker.

Current prototype sources: TrafficLiveNPC live page, Padvark Gauteng page, CityRadar verified hazards GeoJSON, Arrive Alive road-safety RSS and Live Roads Gauteng (which credits SANRAL/TomTom). RSS is filtered for Gauteng/Johannesburg terms. Direct Waze and i-TRAFFIC extraction remain disabled pending permission; Apify is optional.

## Repository layout

| Path | Purpose |
|---|---|
| `app/` | Expo React Native Android application |
| `worker/` | Cloudflare Worker, public-source collectors, optional Apify webhook and Expo push pipeline |
| `docs/` | Threat model, architecture decisions and CI notes |
| `PROJECT.md` | Product scope, runtime and safety decisions |
| `RUNBOOK.md` | Local setup, Apify wiring, Cloudflare and Android builds |
| `KNOWN_LIMITATIONS.md` | Data, privacy, source and operational limitations |

## Run locally

Requirements: Node.js 22.13+, npm, an Android device/emulator for native testing, and an EAS account for cloud APK builds. MapLibre is native; **Expo Go is not supported**.

### Worker mock feed

```bash
cd worker
npm install
npx wrangler d1 migrations apply oopsie-daisy-alerts --local
npx wrangler dev
```

The mock mode is enabled by default. Check `http://localhost:8787/health`.

### Android app

```bash
cd app
npm install
npx expo install --fix
npx expo-doctor
npx expo start
```

The Android emulator defaults to `http://10.0.2.2:8787`. Set `EXPO_PUBLIC_API_BASE` to a reachable Worker URL for a physical device or deployed environment.

### Build an Android test APK

```bash
cd app
npx eas-cli build --platform android --profile preview
```

The preview profile creates an internal APK. EAS authentication and Android FCM V1 service-account credentials plus a matching `google-services.json` are required for remote push testing. A local Metro export is not an APK. See [RUNBOOK.md](RUNBOOK.md) for the complete steps.

## Configuration

- App: `EXPO_PUBLIC_API_BASE` (public API endpoint only; never put Apify credentials in the app).
- Worker secrets: `APIFY_TOKEN`, `APIFY_WEBHOOK_SECRET`.
- Worker bindings: Cloudflare KV and D1 IDs in `worker/wrangler.toml`.
- Android push: FCM V1 service-account credentials in EAS and matching `google-services.json`.

Never commit secrets, raw push tokens or personal location data.

## Safety, privacy and source caveats

- `nThumbsUp` is a confirmation proxy, not a count of independent witnesses.
- Direct Waze Live Map and i-TRAFFIC automated extraction remain disabled pending written permission or an authorised feed. Public-source adapters are experimental and must be reviewed against each publisher's terms before production use.
- CityRadar hazards are a separate category, not accidents; attribution is retained.
- Device-linked Expo push tokens require appropriate POPIA purpose, retention and access controls.
- OpenStreetMap raster tiles are for low-volume prototype use and must follow the tile usage policy.
- The app requests foreground location only and keeps map-centre coordinates locally.

Read [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md), [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md) and [SECURITY.md](SECURITY.md) before operating or distributing the app.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the repository `AGENTS.md`. Use a feature branch and pull request, keep the product's emergency/privacy boundaries intact, and report the exact tests and build commands that ran.
