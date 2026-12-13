# Oopsie Daisy Alerts — Product and Engineering Brief

## Product promise

A friendly heads-up for South African roads: a personal Android app that notifies its owner when an incident in the configured Waze-based Apify feed reaches a chosen confirmation threshold. The daisy-and-warning-mark identity uses deep navy, warm white and golden yellow; keep the interface approachable without trivialising road safety.

## Runtime

```text
Apify schedule (every 2 minutes)
  -> ACTOR.RUN.SUCCEEDED webhook
  -> Cloudflare Worker / Hono
  -> defensive normalization and threshold/dedupe
  -> Expo Push Service
  -> Android app
```

The Apify MCP wrapper is development-time only and must not be included in app or Worker runtime.

## Stack

- Android app: Expo React Native + TypeScript strict + expo-router.
- Map: MapLibre Native + OpenStreetMap raster tiles.
- Device: foreground-only expo-location, expo-notifications, AsyncStorage.
- Backend: Cloudflare Workers + Hono + KV + D1.
- Distribution/testing: EAS preview APK.

## Features

- First-launch safety disclaimer and permission onboarding.
- Qualifying incident list, map and incident detail.
- Google Maps navigation and direct Call 112 action.
- Per-device confirmation threshold (1–20), push on/off, last successful fetch and local test notification.
- Apify webhook, mock feed, stale snapshot fallback, deduplication and optional 15-minute recovery cron.

## Non-goals

Radio/scanner interception, CCTV, emergency dispatch, crowdsourced reporting and fleet-driver mode.

## Safety and privacy invariants

- The app is not an emergency service or official road authority. Call 112 in an emergency. Never use while driving.
- `nThumbsUp` is a confirmation proxy, not a literal count of independent reports.
- Location permission is foreground-only; coordinates stay in AsyncStorage and are not sent to the Worker.
- Push tokens are device-linked data stored in D1 and must never be logged.
- Waze scraping terms must be resolved before commercial use.
- OSM raster tiles are prototype/low-volume only and require compliance with tile usage policy.
- Android push needs FCM V1 credentials in EAS and a matching `google-services.json`; MapLibre needs a custom native build, not Expo Go.

## Source of truth

`app/` and `worker/` contain the implementation. `RUNBOOK.md` is the operational guide; `KNOWN_LIMITATIONS.md` and `docs/THREAT_MODEL.md` record material risks. Repository-wide engineering governance remains in `AGENTS.md` and scoped instruction files.
